import { createCanvas } from "@napi-rs/canvas";
import { writeFile } from "node:fs/promises";

const destination = new URL("../com.martbedard.streamdecknowplaying.sdPlugin/imgs/", import.meta.url);
const icons = [
  { name: "category", size: 28, style: "pair" },
  { name: "plugin", size: 256, style: "badge" },
  { name: "primary", size: 20, style: "left" },
  { name: "companion", size: 20, style: "right" },
  { name: "primary-state", size: 72, style: "left" },
  { name: "companion-state", size: 72, style: "right" },
];
for (const { name, size, style } of icons) {
  for (const scale of [1, 2]) {
    const canvas = createCanvas(size * scale, size * scale);
    const ctx = canvas.getContext("2d");
    ctx.scale(canvas.width / 24, canvas.height / 24);
    if (style === "badge") {
      ctx.fillStyle = "#111820";
      ctx.beginPath();
      ctx.roundRect(0, 0, 24, 24, 5);
      ctx.fill();
    }
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(3, 6, 18, 12, 2);
    ctx.moveTo(12, 6);
    ctx.lineTo(12, 18);
    ctx.stroke();
    ctx.fillStyle = style === "badge" ? "#78e4ca" : "#ffffff";
    if (style !== "right") ctx.fillRect(6, 9, 4, 6);
    if (style !== "left") {
      ctx.fillRect(14, 10, 4, 1.5);
      ctx.fillRect(14, 13, 4, 1.5);
    }
    await writeFile(new URL(`${name}${scale === 2 ? "@2x" : ""}.png`, destination), canvas.toBuffer("image/png"));
  }
}
