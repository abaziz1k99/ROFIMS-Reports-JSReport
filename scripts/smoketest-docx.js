// One-off: render the family-occupation Word template via JsReport's docx recipe.
const fs = require('fs');
const http = require('http');

const DOCX_PATH = 'c:/Users/18622/Desktop/ROFIMS/ROFIMS-Frontend/public/assets/jsreport/family-occupation-template.docx';
const OUT_PATH  = 'c:/Users/18622/Desktop/ROFIMS/jsreport/family-occupation-test.docx';

const docxB64 = fs.readFileSync(DOCX_PATH).toString('base64');

const rows = [
    { ser: 1, familyMemberName: 'Mrs. Sahida Begum',  relation: 'Spouse', occupation: '—', occupationDetails: '—', name: 'Md Rezaul Karim',  rabid: '500008', serviceId: '4045260', rank: 'Cpl',   orgName: 'Army' },
    { ser: 2, familyMemberName: 'Mst Rabeya Khatun', relation: 'Spouse', occupation: 'Housewife', occupationDetails: '—', name: 'Md Abdus Subhan', rabid: '500016', serviceId: '4567',    rank: 'Cpl',   orgName: 'Army' },
    { ser: 3, familyMemberName: '—',                relation: 'Spouse', occupation: '—', occupationDetails: '—', name: 'Nejamul Haque',  rabid: '500006', serviceId: '4515202', rank: 'L Cpl', orgName: 'Army' },
];

const cols = [
    { key: 'ser',                label: 'Ser',                width: '5%'  },
    { key: 'familyMemberName',   label: 'Family Member Name', width: '13%' },
    { key: 'relation',           label: 'Relation',           width: '8%'  },
    { key: 'occupation',         label: 'Occupation',         width: '10%' },
    { key: 'occupationDetails',  label: 'Occupation Details', width: '13%' },
    { key: 'name',               label: 'SRB Member Name',    width: '13%' },
    { key: 'rabid',              label: 'SRB ID',             width: '8%'  },
    { key: 'serviceId',          label: 'Service ID',         width: '9%'  },
    { key: 'rank',               label: 'Rank',               width: '9%'  },
    { key: 'orgName',            label: 'Mother Org',         width: '12%' },
];

const th = 'background:#F7F9FC;color:#8A96B0;font-size:9pt;font-weight:bold;text-transform:uppercase;padding:6px 8px;border-bottom:1px solid #E4E9F2;text-align:left;';
const td = 'padding:6px 8px;border-bottom:1px solid #F0F3F9;color:#1A2744;font-size:10pt;';

const tableHtml = `<table style="width:100%;border-collapse:collapse;font-family:'Segoe UI',sans-serif;">
<thead><tr>${cols.map(c => `<th style="${th}width:${c.width};">${c.label.toUpperCase()}</th>`).join('')}</tr></thead>
<tbody>${rows.map(r => `<tr>${cols.map(c => `<td style="${td}">${r[c.key]}</td>`).join('')}</tr>`).join('')}</tbody>
</table>`;

const body = JSON.stringify({
    template: {
        engine: 'handlebars',
        recipe: 'docx',
        content: ' ',
        docx: {
            templateAsset: { content: docxB64, encoding: 'base64' },
        },
    },
    data: {
        lang: 'en',
        title: 'Family Member Occupation Report (Presently Serving)',
        date: 'May 20, 2026',
        filters: ['Relation Type: Spouse'],
        tableHtml,
    },
});

const req = http.request({
    hostname: 'localhost', port: 5488, path: '/api/report', method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) },
}, res => {
    const chunks = [];
    res.on('data', c => chunks.push(c));
    res.on('end', () => {
        const buf = Buffer.concat(chunks);
        if (res.statusCode === 200) {
            fs.writeFileSync(OUT_PATH, buf);
            console.log('OK', res.statusCode, buf.length, 'bytes →', OUT_PATH);
        } else {
            console.error('FAIL', res.statusCode, '\n', buf.toString('utf8'));
            process.exit(1);
        }
    });
});
req.on('error', e => { console.error('REQ ERR', e.message); process.exit(1); });
req.write(body); req.end();
