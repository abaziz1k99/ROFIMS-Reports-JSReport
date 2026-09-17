// Smoke-test for the two fixes: repeating Word header + PDF page numbers.
//
// (1) Word: render the .docx, post-process to add <w:tblHeader/> to first row
//     of each table, then verify by counting <w:tblHeader/> occurrences.
//
// (2) PDF: render with displayHeaderFooter + footerTemplate, dump byte count
//     (visual verification is up to the user opening the PDF).
const fs = require('fs');
const path = require('path');
const http = require('http');

const FE_NM = 'c:/Users/18622/Desktop/ROFIMS/ROFIMS-Frontend/node_modules';
const JSZip = require(path.join(FE_NM, 'jszip'));

const DOCX_TPL = 'c:/Users/18622/Desktop/ROFIMS/ROFIMS-Frontend/public/assets/jsreport/family-occupation-template.docx';
const OUT_DOCX = 'c:/Users/18622/Desktop/ROFIMS/jsreport/family-occupation-test.docx';
const OUT_PDF  = 'c:/Users/18622/Desktop/ROFIMS/jsreport/family-occupation-test.pdf';

function postJson(body) {
    return new Promise((resolve, reject) => {
        const req = http.request({
            hostname: 'localhost', port: 5488, path: '/api/report', method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) },
        }, res => {
            const chunks = [];
            res.on('data', c => chunks.push(c));
            res.on('end', () => {
                const buf = Buffer.concat(chunks);
                if (res.statusCode === 200) resolve(buf);
                else reject(new Error(`HTTP ${res.statusCode}: ${buf.toString('utf8')}`));
            });
        });
        req.on('error', reject);
        req.write(body); req.end();
    });
}

// Replica of JsReportService.markFirstRowsAsRepeatingHeaders for verification.
function markHeaders(xml) {
    return xml.replace(
        /(<w:tbl\b[^>]*>)([\s\S]*?)(<\/w:tbl>)/g,
        (_full, open, inner, close) => {
            const patchedInner = inner.replace(
                /<w:tr\b([^>]*)>([\s\S]*?)<\/w:tr>/,
                (trMatch, trAttrs, trBody) => {
                    if (trBody.includes('<w:tblHeader')) return trMatch;
                    const trPrMatch = trBody.match(/<w:trPr\b[^>]*>[\s\S]*?<\/w:trPr>/);
                    let newBody;
                    if (trPrMatch) {
                        const newTrPr = trPrMatch[0].replace(/<\/w:trPr>/, '<w:tblHeader/></w:trPr>');
                        newBody = trBody.replace(trPrMatch[0], newTrPr);
                    } else {
                        newBody = '<w:trPr><w:tblHeader/></w:trPr>' + trBody;
                    }
                    return `<w:tr${trAttrs}>${newBody}</w:tr>`;
                },
            );
            return open + patchedInner + close;
        },
    );
}

// ---- Word ------------------------------------------------------------------

(async () => {
    // Build payload (smaller than full smoke-test, enough to verify structure).
    const rows = Array.from({ length: 60 }, (_, i) => ({
        ser: i + 1,
        familyMemberName: `Member ${i + 1}`,
        relation: 'Spouse',
        occupation: '—',
        occupationDetails: '—',
        name: `SRB Member ${i + 1}`,
        rabid: `5000${(i % 100).toString().padStart(2, '0')}`,
        serviceId: `${4000000 + i}`,
        rank: 'Cpl',
        orgName: 'Army',
    }));
    const cols = [
        { key: 'ser', label: 'Ser', width: '5%' },
        { key: 'familyMemberName', label: 'Family Member', width: '15%' },
        { key: 'relation', label: 'Relation', width: '10%' },
        { key: 'occupation', label: 'Occupation', width: '12%' },
        { key: 'name', label: 'SRB Member', width: '15%' },
        { key: 'rabid', label: 'SRB ID', width: '10%' },
        { key: 'serviceId', label: 'Service ID', width: '10%' },
        { key: 'rank', label: 'Rank', width: '10%' },
        { key: 'orgName', label: 'Mother Org', width: '13%' },
    ];
    const GRAY = '#E4E9F2';
    const th = `background:#F7F9FC;color:#8A96B0;font-size:9pt;font-weight:bold;text-transform:uppercase;padding:6px 8px;border:1px solid ${GRAY};text-align:left;`;
    const td = `padding:6px 8px;border:1px solid ${GRAY};color:#1A2744;font-size:10pt;`;
    const tableHtml = `<table style="width:100%;border-collapse:collapse;border:1px solid ${GRAY};font-family:'Segoe UI',sans-serif;">`
        + `<thead><tr>${cols.map(c => `<th style="${th}width:${c.width};">${c.label.toUpperCase()}</th>`).join('')}</tr></thead>`
        + `<tbody>${rows.map(r => `<tr>${cols.map(c => `<td style="${td}">${r[c.key]}</td>`).join('')}</tr>`).join('')}</tbody>`
        + `</table>`;

    const docxB64 = fs.readFileSync(DOCX_TPL).toString('base64');
    const docxBuf = await postJson(JSON.stringify({
        template: {
            engine: 'handlebars', recipe: 'docx', content: ' ',
            docx: { templateAsset: { content: docxB64, encoding: 'base64' } },
        },
        data: {
            title: 'Family Member Occupation Report (60-row test)',
            date: 'May 20, 2026',
            filters: ['Relation Type: Spouse', 'Status: Servings'],
            tableHtml,
        },
    }));

    const zip = await JSZip.loadAsync(docxBuf);
    const xmlBefore = await zip.file('word/document.xml').async('string');
    const xmlAfter = markHeaders(xmlBefore);
    zip.file('word/document.xml', xmlAfter);
    const patched = await zip.generateAsync({ type: 'nodebuffer' });
    fs.writeFileSync(OUT_DOCX, patched);

    const tblHeaderBefore = (xmlBefore.match(/<w:tblHeader/g) || []).length;
    const tblHeaderAfter = (xmlAfter.match(/<w:tblHeader/g) || []).length;
    const tableCount = (xmlAfter.match(/<w:tbl\b/g) || []).length;
    console.log(`[docx] tables: ${tableCount}  tblHeader before: ${tblHeaderBefore}  after: ${tblHeaderAfter}  → ${OUT_DOCX}`);
    if (tblHeaderAfter !== tableCount) {
        console.error('!!! Expected one <w:tblHeader/> per table, got mismatch.');
        process.exit(1);
    }

    // ---- PDF --------------------------------------------------------------

    const htmlTemplate = fs.readFileSync(
        'c:/Users/18622/Desktop/ROFIMS/ROFIMS-Frontend/src/app/Components/Features/employee-reports/report-family-occupation/report-family-occupation.jsreport-template.ts',
        'utf8',
    ).match(/`([\s\S]*?)`/)[1];

    const pdfBuf = await postJson(JSON.stringify({
        template: {
            engine: 'handlebars', recipe: 'chrome-pdf', content: htmlTemplate,
            chrome: {
                format: 'A4', landscape: true,
                marginTop: '0.6cm', marginBottom: '1.2cm',
                marginLeft: '0.6cm', marginRight: '0.6cm',
                printBackground: true,
                displayHeaderFooter: true,
                headerTemplate: '<span></span>',
                footerTemplate: '<div style="font-size:9px;color:#8a96b0;width:100%;text-align:center;padding:0 8px;">Page <span class="pageNumber"></span> of <span class="totalPages"></span></div>',
            },
        },
        data: {
            lang: 'en', title: 'Family Member Occupation Report (60-row test)', date: 'May 20, 2026',
            filters: ['Relation Type: Spouse'],
            labels: {
                ser: 'Ser', familyMemberName: 'Family Member Name', relation: 'Relation',
                occupation: 'Occupation', occupationDetails: 'Occupation Details',
                rabMemberName: 'SRB Member Name', rabId: 'SRB ID', serviceId: 'Service ID',
                rank: 'Rank', motherOrg: 'Mother Org',
            },
            rows,
        },
    }));
    fs.writeFileSync(OUT_PDF, pdfBuf);
    console.log(`[pdf] ${pdfBuf.length} bytes → ${OUT_PDF}`);
})().catch(err => { console.error(err); process.exit(1); });
