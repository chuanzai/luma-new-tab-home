const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

test("toolbar click opens the Luma new tab page", () => {
  let clickHandler;
  let openedUrl;
  const context = {
    chrome: {
      action: {
        onClicked: {
          addListener(handler) {
            clickHandler = handler;
          }
        }
      },
      tabs: {
        create(details) {
          openedUrl = details.url;
        }
      },
      runtime: {
        getURL(page) {
          return `chrome-extension://test/${page}`;
        }
      }
    }
  };
  const source = fs.readFileSync(path.join(__dirname, "../background.js"), "utf8");
  vm.runInNewContext(source, context);

  assert.equal(typeof clickHandler, "function");
  clickHandler();
  assert.equal(openedUrl, "chrome-extension://test/newtab.html");
});
