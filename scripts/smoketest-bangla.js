// Smoke-test: send Bangla data through the docx pipeline, verify the chars
// survive into word/document.xml (not converted to '?') AND that the table row
// run elements pick up cs="SolaimanLipi" so Word will render them.
const fs = require('fs');
const path = require('path');
const http = require('http');

const FE_NM = 'c:/Users/18622/Desktop/ROFIMS/ROFIMS-Frontend/node_modules';
const JSZip = require(path.join(FE_NM, 'jszip'));

const DOCX_TPL = 'c:/Users/18622/Desktop/ROFIMS/ROFIMS-Frontend/public/assets/jsreport/family-occupation-template.docx';
const OUT_DOCX = 'c:/Users/18622/Desktop/ROFIMS/jsreport/family-occupation-bangla-test.docx';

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

(async () => {
    const rows = [
        { ser: '১', familyMemberName: 'মোছাঃ রাবেয়া খাতুন', relation: 'স্বামী/স্ত্রী', occupation: 'গৃহিণী', occupationDetails: '—', name: 'মোঃ আব্দুস সোবহান', rabid: '৫০০০১৬', serviceId: '৪৫৬৭', rank: 'কর্পোরাল', orgName: 'সেনাবাহিনী' },
        { ser: '২', familyMemberName: 'মোছাঃ আয়েশা বেগম',  relation: 'স্বামী/স্ত্রী', occupation: 'শিক্ষক',  occupationDetails: '—', name: 'মেজর আহমেদ খান',    rabid: '৫০০০২০', serviceId: '৪৫৬৮', rank: 'মেজর',     orgName: 'সেনাবাহিনী' },
    ];
    const cols = [
        { key: 'ser',              label: 'ক্রমিক',                width: '5%'  },
        { key: 'familyMemberName', label: 'পরিবারের সদস্যের নাম', width: '15%' },
        { key: 'relation',         label: 'সম্পর্ক',                width: '10%' },
        { key: 'occupation',       label: 'পেশা',                   width: '12%' },
        { key: 'name',             label: 'এসআরবি সদস্যের নাম',    width: '15%' },
        { key: 'rabid',            label: 'এসআরবি আইডি',           width: '10%' },
        { key: 'serviceId',        label: 'ব্যক্তিগত নম্বর',         width: '10%' },
        { key: 'rank',             label: 'পদবি',                   width: '10%' },
        { key: 'orgName',          label: 'মাতৃ সংস্থা',             width: '13%' },
    ];
    const GRAY = '#E4E9F2';
    const FONT = 'SolaimanLipi';
    const th = `background:#F7F9FC;color:#8A96B0;font-family:${FONT};font-size:9pt;font-weight:bold;text-transform:uppercase;padding:6px 8px;border:1px solid ${GRAY};text-align:left;`;
    const td = `padding:6px 8px;border:1px solid ${GRAY};color:#1A2744;font-family:${FONT};font-size:10pt;`;
    const tableHtml = `<table style="width:100%;border-collapse:collapse;border:1px solid ${GRAY};font-family:${FONT};">`
        + `<thead><tr>${cols.map(c => `<th style="${th}width:${c.width};">${c.label}</th>`).join('')}</tr></thead>`
        + `<tbody>${rows.map(r => `<tr>${cols.map(c => `<td style="${td}">${r[c.key]}</td>`).join('')}</tr>`).join('')}</tbody>`
        + `</table>`;

    const docxB64 = fs.readFileSync(DOCX_TPL).toString('base64');
    const docxBuf = await postJson(JSON.stringify({
        template: {
            engine: 'handlebars', recipe: 'docx', content: ' ',
            docx: { templateAsset: { content: docxB64, encoding: 'base64' } },
        },
        data: {
            title: 'পরিবারের সদস্যের পেশা প্রতিবেদন (কর্মরত)',
            date: '২০ মে, ২০২৬',
            filters: ['সম্পর্কের ধরণ: স্বামী/স্ত্রী'],
            tableHtml,
        },
    }));
    fs.writeFileSync(OUT_DOCX, docxBuf);

    const zip = await JSZip.loadAsync(docxBuf);
    const xml = await zip.file('word/document.xml').async('string');

    // (1) Bangla chars survive — search for a distinctive substring
    const banglaSamples = ['মোছাঃ', 'রাবেয়া', 'গৃহিণী', 'সেনাবাহিনী', 'প্রতিবেদন'];
    for (const s of banglaSamples) {
        if (!xml.includes(s)) {
            console.error(`!!! Bangla string missing in document.xml: "${s}"`);
            process.exit(1);
        }
    }
    console.log(`[bangla chars] all ${banglaSamples.length} sample strings found in document.xml`);

    // (2) cs="SolaimanLipi" set on the run-fonts — count
    const csCount = (xml.match(/w:cs="SolaimanLipi"/g) || []).length;
    const asciiCount = (xml.match(/w:ascii="SolaimanLipi"/g) || []).length;
    console.log(`[run fonts] w:ascii="SolaimanLipi" appears ${asciiCount} times, w:cs="SolaimanLipi" appears ${csCount} times`);

    if (csCount === 0) {
        console.error('!!! No w:cs="SolaimanLipi" found — Word will likely render Bangla as ?');
        process.exit(1);
    }

    console.log(`OK → ${OUT_DOCX} (${docxBuf.length} bytes)`);
})().catch(err => { console.error(err); process.exit(1); });
