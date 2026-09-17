/**
 * One-off generator for the Word "shell" template used by JsReport's docx recipe.
 *
 * Produces: ROFIMS-Frontend/public/assets/jsreport/family-occupation-template.docx
 *
 * Run with:
 *   "C:/Program Files/nodejs/node.exe" jsreport/scripts/generate-family-occupation-docx.js
 *
 * Strategy: the Word template is a thin shell with title / date / filter
 * placeholders and a single `{{{docxHtml content=tableHtml}}}` placeholder for
 * the table. The Angular side renders the HTML table as a string (header +
 * body rows with inline styles) and ships it as data.tableHtml. JsReport's
 * docxHtml helper converts the HTML to native Word content (tables, shading,
 * borders, etc.) at render time.
 *
 * Why this and not a native Word table with `{{#each rows}}`: jsreport-docx
 * does not auto-repeat table rows for plain Handlebars #each blocks. Its
 * built-in `{{#docxTable rows=… columns=…}}` is for fully dynamic grids and
 * does not preserve a custom header row. docxHtml is the supported way to
 * inject arbitrary, well-styled table content.
 */
const fs = require('fs');
const path = require('path');

const FE_NODE_MODULES = path.resolve(
    'c:/Users/18622/Desktop/ROFIMS/ROFIMS-Frontend/node_modules'
);
const OUT_PATH = path.resolve(
    'c:/Users/18622/Desktop/ROFIMS/ROFIMS-Frontend/public/assets/jsreport/family-occupation-template.docx'
);

const {
    Document, Packer, Paragraph, TextRun, AlignmentType,
    PageOrientation, Footer, PageNumber,
} = require(path.join(FE_NODE_MODULES, 'docx'));

// Match the palette used by the chrome-pdf template.
const COLOR_TITLE = '0F1F3D';
const COLOR_MUTED = '8A96B0';

// SolaimanLipi ships with Windows 10+ and renders both Latin and Indic scripts
// (Bangla, Devanagari, …) — set it on both `ascii`/`hAnsi` (Latin) and `cs`
// (complex-script for Bangla) so Word doesn't render Bangla as '?'. Vrinda is
// the Bangla-specific Windows fallback if SolaimanLipi is missing.
const FONT_NAME = { ascii: 'SolaimanLipi', hAnsi: 'SolaimanLipi', cs: 'SolaimanLipi' };

function runText(text, opts = {}) {
    return new TextRun({
        text,
        font: opts.font || FONT_NAME,
        size: opts.size || 21,
        bold: !!opts.bold,
        color: opts.color || '1A2744',
        characterSpacing: opts.spacing,
    });
}

// Top-level organization title — appears above the per-report title.
const orgTitlePara = new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { after: 100 },
    children: [runText('SPECIAL RESPONSE BATTALION', { size: 34, bold: true, color: COLOR_TITLE, spacing: 16 })],
});

const titlePara = new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { after: 80 },
    children: [runText('{{title}}', { size: 27, bold: true, color: '34495E', spacing: 4 })],
});

const datePara = new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { after: 160 },
    children: [runText('{{date}}', { size: 20, color: COLOR_MUTED })],
});

// Conditional filter line ("Filter A  ·  Filter B  ·  …").
const filterPara = new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { after: 200 },
    children: [
        new TextRun({ text: '{{#if filters.length}}', font: FONT_NAME, size: 18 }),
        new TextRun({ text: '{{#each filters}}', font: FONT_NAME, size: 18 }),
        runText('{{this}}', { size: 18, color: '0D9C70' }),
        new TextRun({ text: '{{#unless @last}}  ·  {{/unless}}', font: FONT_NAME, size: 18, color: 'A9B4C7' }),
        new TextRun({ text: '{{/each}}', font: FONT_NAME, size: 18 }),
        new TextRun({ text: '{{/if}}', font: FONT_NAME, size: 18 }),
    ],
});

// docxHtml placeholder — JsReport replaces this with the native-Word render of
// the HTML in data.tableHtml. The triple-stash isn't needed because docxHtml is
// a helper call (not a {{value}} substitution that Handlebars would HTML-escape).
const tablePara = new Paragraph({
    children: [new TextRun({ text: '{{docxHtml content=tableHtml}}', font: FONT_NAME, size: 21 })],
});

const footer = new Footer({
    children: [
        new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [
                new TextRun({ text: 'Page ', font: FONT_NAME, size: 16, color: COLOR_MUTED }),
                new TextRun({ children: [PageNumber.CURRENT], font: FONT_NAME, size: 16, color: COLOR_MUTED }),
                new TextRun({ text: ' of ', font: FONT_NAME, size: 16, color: COLOR_MUTED }),
                new TextRun({ children: [PageNumber.TOTAL_PAGES], font: FONT_NAME, size: 16, color: COLOR_MUTED }),
            ],
        }),
    ],
});

const doc = new Document({
    creator: 'ROFIMS / JsReport docx template generator',
    title: 'Family Occupation Report Template',
    styles: { default: { document: { run: { font: FONT_NAME, size: 21 } } } },
    sections: [
        {
            properties: {
                page: {
                    size: { orientation: PageOrientation.LANDSCAPE },
                    margin: { top: 720, bottom: 720, left: 720, right: 720 },
                },
            },
            footers: { default: footer },
            children: [orgTitlePara, titlePara, datePara, filterPara, tablePara],
        },
    ],
});

(async () => {
    const buf = await Packer.toBuffer(doc);
    fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
    fs.writeFileSync(OUT_PATH, buf);
    console.log('Wrote', OUT_PATH, buf.length, 'bytes');
})();
