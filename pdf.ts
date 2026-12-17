import fontkit from "@pdf-lib/fontkit";
import {
  PDFDocument,
  PageSizes,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFPage,
} from "pdf-lib";
import { paperWidth } from "./pages";

const fontBytes = () =>
  Uint8Array.from(
    atob(document.getElementById("score-font")!.textContent!),
    (c) => c.charCodeAt(0),
  );
let fontData: Uint8Array<ArrayBuffer>;
export async function loadPreviewFont() {
  if (fontData) return;
  fontData = fontBytes();
  const face = await new FontFace("Xianxu", fontData).load();
  document.fonts.add(face);
}

function color(value: string) {
  const parts = value.match(/^rgb\((\d+), (\d+), (\d+)\)$/);
  return parts
    ? rgb(+parts[1] / 255, +parts[2] / 255, +parts[3] / 255)
    : undefined;
}

type Fonts = {
  regular: PDFFont;
  bold: PDFFont;
  serif: PDFFont;
  chinese: PDFFont;
  chars: Set<number>;
};
// Titles can contain names or symbols outside the bundled Simplified Chinese subset.
// Only in that case use the browser's local fallback for this individual text run.
async function fallback(
  page: PDFPage,
  text: string,
  size: number,
  x: number,
  y: number,
  anchor: number,
  style: CSSStyleDeclaration,
) {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  const font = `${style.fontWeight} 96px sans-serif`;
  ctx.font = font;
  canvas.width = Math.ceil(ctx.measureText(text).width) + 12;
  canvas.height = 132;
  ctx.font = font;
  ctx.fillStyle = style.fill;
  ctx.fillText(text, 6, 100);
  const image = await page.doc.embedPng(canvas.toDataURL());
  const { width, height } = image.scale(size / 96);
  page.drawImage(image, {
    x: x - width * anchor,
    y: y - (32 * size) / 96,
    width,
    height,
  });
}

// The print renderer uses only uniform scales and translations. Normalize nested
// SVG viewports to page space, so zooming and scrolling cannot affect the PDF.
async function drawSheet(svg: SVGSVGElement, page: PDFPage, fonts: Fonts) {
  const ratio = page.getWidth() / paperWidth;
  const origin = svg.getScreenCTM()!.inverse();
  for (const node of svg.querySelectorAll<SVGGraphicsElement>(
    "path,rect:not(.wash),circle,text",
  )) {
    const matrix = origin.multiply(node.getScreenCTM()!);
    const scale = matrix.a * ratio;
    const attribute = (name: string) => Number(node.getAttribute(name) ?? 0);
    const left = matrix.e * ratio,
      top = page.getHeight() - matrix.f * ratio;
    const style = getComputedStyle(node);
    const fill = color(style.fill),
      stroke = color(style.stroke);
    const lineWidth = stroke ? parseFloat(style.strokeWidth) : 0;
    const outline = { borderColor: stroke, borderWidth: lineWidth * scale };
    if (node instanceof SVGPathElement) {
      page.drawSvgPath(node.getAttribute("d")!, {
        x: left,
        y: top,
        scale,
        color: fill,
        borderColor: stroke,
        borderWidth: lineWidth,
      });
    } else if (node instanceof SVGCircleElement) {
      page.drawCircle({
        x: left + attribute("cx") * scale,
        y: top - attribute("cy") * scale,
        size: attribute("r") * scale,
        color: fill,
        ...outline,
      });
    } else if (node instanceof SVGRectElement) {
      const height = attribute("height") * scale;
      page.drawRectangle({
        x: left + attribute("x") * scale,
        y: top - attribute("y") * scale - height,
        width: attribute("width") * scale,
        height,
        color: fill,
        ...outline,
      });
    } else if (node instanceof SVGTextElement && node.textContent) {
      const text = node.textContent;
      const size = parseFloat(style.fontSize) * scale;
      const anchor =
        style.textAnchor === "middle"
          ? 0.5
          : style.textAnchor === "end"
            ? 1
            : 0;
      const x = left + attribute("x") * scale,
        y = top - attribute("y") * scale;
      const font =
        text === "×"
          ? fonts.bold
          : /[^\x20-\x7e]/.test(text)
            ? fonts.chinese
            : style.fontFamily.includes("Georgia")
              ? fonts.serif
              : Number(style.fontWeight) >= 600
                ? fonts.bold
                : fonts.regular;
      if (
        font === fonts.chinese &&
        Array.from(text).some((c) => !fonts.chars.has(c.codePointAt(0)!))
      ) {
        await fallback(page, text, size, x, y, anchor, style);
        continue;
      }
      const width = font.widthOfTextAtSize(text, size);
      const start = x - anchor * width;
      // White knockouts behind fret numbers keep the six staff lines legible.
      if (
        node.getAttribute("paint-order") === "stroke" ||
        style.paintOrder.startsWith("stroke")
      ) {
        page.drawRectangle({
          x: start - scale,
          y: y - size * 0.08,
          width: width + 2 * scale,
          height: size * 0.79,
          color: rgb(1, 1, 1),
        });
      }
      page.drawText(text, { font, x: start, y, size, color: fill });
    }
  }
}

export async function downloadPDF(
  container: HTMLElement,
  title: string,
  progress: (page: number) => void,
) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(title);
  pdf.setCreator("弦序 · 吉他练习室");
  pdf.registerFontkit(fontkit);
  const chinese = await pdf.embedFont(fontData ?? fontBytes(), {
    subset: true,
  });
  const fonts: Fonts = {
    chinese,
    chars: new Set(chinese.getCharacterSet()),
    regular: await pdf.embedFont(StandardFonts.Helvetica),
    bold: await pdf.embedFont(StandardFonts.HelveticaBold),
    serif: await pdf.embedFont(StandardFonts.TimesRomanBold),
  };
  const sheets = container.querySelectorAll<SVGSVGElement>(".sheet");
  for (let i = 0; i < sheets.length; i++) {
    if (!container.isConnected) return;
    progress(i + 1);
    await drawSheet(sheets[i], pdf.addPage(PageSizes.A4), fonts);
    await new Promise((resolve) => window.setTimeout(resolve, 0));
  }
  const bytes = await pdf.save();
  const link = document.createElement("a");
  const url = URL.createObjectURL(
    new Blob([new Uint8Array(bytes)], { type: "application/pdf" }),
  );
  link.download = title.replace(/[\\/:*?"<>|]/g, "-") + ".pdf";
  link.href = url;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 60000);
}
