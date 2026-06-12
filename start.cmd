@echo off
REM Start JsReport CE server on http://localhost:5488.
REM
REM Why this script and not "npm start": a stray "node" npm package installed at
REM C:\Users\18622\node_modules\ shadows the real Node when npm prepends every
REM parent node_modules/.bin to PATH. We bypass that by invoking the *real* node
REM (C:\Program Files\nodejs\node.exe) directly against the jsreport CLI entry.
SETLOCAL
CD /D "%~dp0"
"C:\Program Files\nodejs\node.exe" "%~dp0node_modules\@jsreport\jsreport-cli\cli.js" start
