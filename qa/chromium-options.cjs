const { pathToFileURL } = require('node:url');
module.exports = async function chromiumOptions() {
  if (process.env.RIPPLE_SPARTICUZ_MODULE) {
    const { default: browser } = await import(pathToFileURL(process.env.RIPPLE_SPARTICUZ_MODULE).href);
    return { executablePath: await browser.executablePath(), args: browser.args };
  }
  return process.env.RIPPLE_CHROMIUM ? { executablePath: process.env.RIPPLE_CHROMIUM } : {};
};
