#!/usr/bin/env node
/*
 * Bundle a game into one self-contained HTML file (CSS and JS inlined),
 * handy for e-mailing to students or uploading to a course site.
 *
 *   node tools/build.js                        -> dist/long-and-variable.html and dist/crowding-out.html
 *   node tools/build.js index.html             -> dist/long-and-variable.html only
 *   node tools/build.js crowding-out.html      -> dist/crowding-out.html only
 *   node tools/build.js index.html --fragment out -> also writes a head/body fragment
 */
'use strict';
var fs = require('fs');
var path = require('path');

var root = path.join(__dirname, '..');
var PAGES = { 'index.html': 'long-and-variable.html', 'crowding-out.html': 'crowding-out.html' };

function inline(src) {
  return src
    .replace(/<link rel="stylesheet" href="(css\/[^"]+)">/g, function (_, f) {
      return '<style>\n' + fs.readFileSync(path.join(root, f), 'utf8') + '</style>';
    })
    .replace(/<script src="(js\/[^"]+)"><\/script>/g, function (_, f) {
      return '<script>\n' + fs.readFileSync(path.join(root, f), 'utf8').replace(/<\/script/gi, '<\\/script') + '</script>';
    })
    // Links between the two games point at the bundled files.
    .replace(/href="index\.html"/g, 'href="long-and-variable.html"');
}

var args = process.argv.slice(2);
var pages = args.filter(function (a) { return PAGES[a]; });
if (!pages.length) pages = Object.keys(PAGES);
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
pages.forEach(function (page) {
  var out = inline(fs.readFileSync(path.join(root, page), 'utf8'));
  fs.writeFileSync(path.join(root, 'dist', PAGES[page]), out);
  console.log('wrote dist/' + PAGES[page] + ' (' + Math.round(out.length / 1024) + ' KB)');
  var i = args.indexOf('--fragment');
  if (i > -1 && args[i + 1] && pages.length === 1) {
    var head = out.split('<!-- build:head -->')[1].split('<!-- /build:head -->')[0];
    var body = out.split('<!-- build:body -->')[1].split('<!-- /build:body -->')[0];
    fs.writeFileSync(args[i + 1], head.trim() + '\n' + body.trim() + '\n');
    console.log('wrote fragment ' + args[i + 1]);
  }
});
