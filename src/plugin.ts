import { fileURLToPath } from "node:url";
import streamDeck, {
  action, SingletonAction,
  type DialDownEvent, type DialRotateEvent, type DialUpEvent, type DidReceiveSettingsEvent,
  type TouchTapEvent, type WillAppearEvent, type WillDisappearEvent,
} from "@elgato/streamdeck";
import { AppleMusicProvider } from "./providers/AppleMusicProvider.ts";
import { DisplayCoordinator, type PanelRole } from "./rendering/DisplayCoordinator.ts";

streamDeck.logger.setLevel("info");

const provider = new AppleMusicProvider(fileURLToPath(new URL("../scripts/Music.applescript", import.meta.url)));
const display = new DisplayCoordinator(provider, message => streamDeck.logger.warn(message));

abstract class Panel extends SingletonAction {
  abstract readonly role: PanelRole;

  onWillAppear({ action, payload }: WillAppearEvent): void {
    if (!action.isDial()) return;
    const { column, row } = action.coordinates;
    display.appear({
      id: action.id, device: action.device.id, column, row, role: this.role, settings: payload.settings,
      send: panel => action.setFeedback({ panel }),
      alert: () => action.showAlert(),
    });
  }

  onWillDisappear({ action }: WillDisappearEvent): void {
    display.disappear(action.id);
  }

  onDidReceiveSettings({ action, payload }: DidReceiveSettingsEvent): void {
    display.update(action.id, payload.settings);
  }

  onDialRotate({ action, payload }: DialRotateEvent): void {
    display.dial(action.id, "rotate", payload.ticks, payload.pressed);
  }

  onDialDown({ action }: DialDownEvent): void {
    display.dial(action.id, "down");
  }

  onDialUp({ action }: DialUpEvent): void {
    display.dial(action.id, "up");
  }

  onTouchTap({ action, payload }: TouchTapEvent): void {
    display.dial(action.id, "touch", 0, payload.hold);
  }
}

@action({ UUID: "com.martbedard.streamdecknowplaying.primary" })
class PrimaryPanel extends Panel {
  readonly role = "primary";
}

@action({ UUID: "com.martbedard.streamdecknowplaying.companion" })
class CompanionPanel extends Panel {
  readonly role = "companion";
}

streamDeck.actions.registerAction(new PrimaryPanel());
streamDeck.actions.registerAction(new CompanionPanel());
streamDeck.devices.onDeviceDidConnect(({ device }) => display.deviceConnected(device.id, true));
streamDeck.devices.onDeviceDidDisconnect(({ device }) => display.deviceConnected(device.id, false));
streamDeck.system.onSystemDidWakeUp(() => display.refresh());
streamDeck.system.onApplicationDidLaunch(({ application }) => {
  if (application === "com.apple.Music") display.refresh();
});
streamDeck.system.onApplicationDidTerminate(({ application }) => {
  if (application === "com.apple.Music") display.refresh();
});
await streamDeck.connect();
