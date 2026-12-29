import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { categories } from "../app/model.ts";
import files from "../app/images.json" with { type: "json" };
import { cover, localImage, thumbnails } from "../app/images.ts";

const entries = categories.flatMap((category) => category.entries);

test("All covers, alternate languages, variants and avatars have local WebPs", () => {
  const sources = new Set();
  const assets = new Set();
  for (const p of entries) {
    for (const src of [
      p.image,
      p.altImage,
      ...p.variants.map((v) => v.image),
      p.avatar,
    ]) {
      if (!src) continue;
      sources.add(src);
      assert.equal(files[src]?.length, src === p.avatar ? 1 : 2, p.id);
      for (const id of files[src]) {
        assets.add(id + ".webp");
        const bytes = readFileSync("public/images/" + id + ".webp");
        assert.equal(bytes.toString("ascii", 8, 12), "WEBP");
        assert.equal(
          createHash("sha256").update(bytes).digest("hex").slice(0, 16),
          id,
        );
        if (src.endsWith(".gif")) assert.ok(bytes.includes("ANIM"));
      }
    }
  }
  assert.deepEqual(new Set(Object.keys(files)), sources);
  assert.deepEqual(new Set(readdirSync("public/images")), assets);
});

test("Next award uses only its localized covers and unique small avatars", () => {
  for (const en of [false, true]) {
    const all = new Set();
    for (const category of categories) {
      const paths = thumbnails(category.entries, en);
      const expected = new Set();
      for (const entry of category.entries) {
        const source = en && entry.altImage ? entry.altImage : entry.image;
        assert.equal(cover(entry, en), source);
        if (source) {
          expected.add(localImage(source));
          assert.ok(!paths.includes(localImage(source, true)));
        }
        expected.add(localImage(entry.avatar));
      }
      assert.equal(paths.length, expected.size);
      assert.deepEqual(new Set(paths), expected);
      for (const path of paths) {
        assert.match(path, /^\.\/images\/[a-f0-9]{16}\.webp$/);
        all.add(path);
      }
    }
    const size = (paths) =>
      [...paths].reduce(
        (total, name) => total + statSync("public/" + name).size,
        0,
      );
    assert.ok(size(thumbnails(categories[0].entries, en)) < 500000);
    assert.ok(size(all) < 3000000);
  }
});

test("Preloading pauses in the background, resumes, and cancels on navigation", async (t) => {
  const { warmThumbnails } = await import("../app/images.ts");
  const document = Object.assign(new EventTarget(), {
    readyState: "complete",
    hidden: true,
  });
  const requests = [];
  let scheduled;
  const window = {
    setTimeout(fn) {
      scheduled = fn;
      return 1;
    },
    clearTimeout() {
      scheduled = undefined;
    },
    removeEventListener() {},
  };
  class Image {
    set src(value) {
      this.path = value;
      requests.push(this);
    }
  }
  const connection = { saveData: true, effectiveType: "4g" };
  const mocks = { document, window, Image, navigator: { connection } };
  for (const [name, value] of Object.entries(mocks)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true });
    t.after(() => {
      if (original) Object.defineProperty(globalThis, name, original);
      else delete globalThis[name];
    });
  }
  const entries = categories[1].entries;
  assert.equal(warmThumbnails(entries, false), undefined);
  connection.saveData = false;
  connection.effectiveType = "2g";
  assert.equal(warmThumbnails(entries, false), undefined);
  connection.effectiveType = "4g";
  const cancel = warmThumbnails(entries, false);
  scheduled();
  assert.equal(requests.length, 0);
  document.hidden = false;
  document.dispatchEvent(new Event("visibilitychange"));
  assert.equal(requests.length, 1);
  assert.equal(requests[0].fetchPriority, "low");
  requests[0].onerror();
  assert.equal(requests.length, 2);
  assert.deepEqual(
    requests.map((i) => i.path),
    thumbnails(entries, false).slice(0, 2),
  );
  cancel();
  requests[1].onload();
  assert.equal(requests.length, 2);
});
