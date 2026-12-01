import streamDeck, { action, SingletonAction, type WillAppearEvent } from "@elgato/streamdeck";

class Panel extends SingletonAction {
  onWillAppear({ action }: WillAppearEvent): Promise<void> | undefined {
    if (!action.isDial()) return;
    return action.setFeedback({
      panel: '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"><rect width="200" height="100" fill="#161c26"/></svg>',
    });
  }
}

@action({ UUID: "com.martbedard.streamdecknowplaying.primary" })
class PrimaryPanel extends Panel {}

@action({ UUID: "com.martbedard.streamdecknowplaying.companion" })
class CompanionPanel extends Panel {}

streamDeck.actions.registerAction(new PrimaryPanel());
streamDeck.actions.registerAction(new CompanionPanel());
await streamDeck.connect();
