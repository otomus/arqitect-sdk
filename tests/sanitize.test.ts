import { describe, it, expect } from "vitest";
import { sanitizeText, sanitizeId, sanitizeEnvelope } from "../src/sanitize.js";
import { envelopeFactory, envelopeContentFactory } from "./factories.js";
import type { ArqitectEnvelope } from "../src/types.js";

describe("sanitizeText", () => {
  // --- Passthrough (safe content) ---

  it("should pass through plain text unchanged", () => {
    expect(sanitizeText("Hello, world!")).toBe("Hello, world!");
  });

  it("should preserve markdown formatting", () => {
    const md = "**bold** and *italic* and `code` and [link](https://example.com)";
    expect(sanitizeText(md)).toBe(md);
  });

  it("should preserve markdown headings and lists", () => {
    const md = "# Heading\n\n- item 1\n- item 2\n\n1. ordered";
    expect(sanitizeText(md)).toBe(md);
  });

  it("should preserve safe HTML tags", () => {
    const html = '<strong>bold</strong> <em>italic</em> <a href="https://example.com">link</a>';
    expect(sanitizeText(html)).toBe(html);
  });

  it("should preserve HTML entities", () => {
    expect(sanitizeText("&amp; &lt; &gt; &quot;")).toBe("&amp; &lt; &gt; &quot;");
  });

  it("should preserve safe data:image URIs", () => {
    const html = '<img src="data:image/png;base64,abc123">';
    expect(sanitizeText(html)).toBe(html);
  });

  // --- Script tag removal ---

  it("should strip <script> tags with content", () => {
    expect(sanitizeText('<script>alert("xss")</script>')).toBe("");
  });

  it("should strip <script> tags case-insensitively", () => {
    expect(sanitizeText('<SCRIPT>alert("xss")</SCRIPT>')).toBe("");
    expect(sanitizeText('<Script>alert("xss")</Script>')).toBe("");
  });

  it("should strip <script> tags with attributes", () => {
    expect(sanitizeText('<script src="evil.js"></script>')).toBe("");
  });

  it("should strip orphan <script> tags without closing tag", () => {
    expect(sanitizeText('<script>alert("xss")')).toBe('alert("xss")');
  });

  it("should strip multiline script tags", () => {
    const input = `<script>
      var x = 1;
      alert(x);
    </script>`;
    expect(sanitizeText(input)).toBe("");
  });

  it("should strip script tags mixed with safe content", () => {
    expect(sanitizeText('Hello <script>alert(1)</script> world')).toBe("Hello  world");
  });

  // --- Dangerous tag removal ---

  it("should strip <iframe> tags", () => {
    expect(sanitizeText('<iframe src="https://evil.com"></iframe>')).toBe("");
  });

  it("should strip <object> tags", () => {
    expect(sanitizeText('<object data="evil.swf"></object>')).toBe("");
  });

  it("should strip <embed> tags", () => {
    expect(sanitizeText('<embed src="evil.swf">')).toBe("");
  });

  it("should strip <form> tags", () => {
    expect(sanitizeText('<form action="https://evil.com"><input></form>')).toBe("<input>");
  });

  it("should strip <base> tags", () => {
    expect(sanitizeText('<base href="https://evil.com">')).toBe("");
  });

  it("should strip <meta> tags", () => {
    expect(sanitizeText('<meta http-equiv="refresh" content="0;url=evil">')).toBe("");
  });

  it("should strip <link> tags", () => {
    expect(sanitizeText('<link rel="stylesheet" href="evil.css">')).toBe("");
  });

  it("should strip <style> tags with content", () => {
    expect(sanitizeText("<style>body{background:url(evil)}</style>")).toBe("");
  });

  it("should strip <svg> tags with content", () => {
    expect(sanitizeText('<svg onload="alert(1)"><circle r="10"></circle></svg>')).toBe("");
  });

  it("should strip <math> tags with content", () => {
    expect(sanitizeText("<math><mi>x</mi></math>")).toBe("");
  });

  it("should strip <applet> tags", () => {
    expect(sanitizeText('<applet code="evil.class"></applet>')).toBe("");
  });

  // --- Event handler attribute stripping ---

  it("should strip onerror attribute from img tags", () => {
    expect(sanitizeText('<img src="x" onerror="alert(1)">')).toBe('<img src="x">');
  });

  it("should strip onclick attribute", () => {
    expect(sanitizeText('<a href="#" onclick="evil()">click</a>')).toBe(
      '<a href="#">click</a>',
    );
  });

  it("should strip onmouseover attribute", () => {
    expect(sanitizeText('<div onmouseover="steal()">hover</div>')).toBe("<div>hover</div>");
  });

  it("should strip onload attribute", () => {
    expect(sanitizeText('<body onload="init()">')).toBe("<body>");
  });

  it("should strip event handlers case-insensitively", () => {
    expect(sanitizeText('<img src="x" OnError="alert(1)">')).toBe('<img src="x">');
    expect(sanitizeText('<div ONCLICK="evil()">')).toBe("<div>");
  });

  it("should strip multiple event handlers from one tag", () => {
    expect(sanitizeText('<div onclick="a()" onmouseover="b()">text</div>')).toBe(
      "<div>text</div>",
    );
  });

  // --- Dangerous URI scheme removal ---

  it("should neutralize javascript: URIs in href", () => {
    const result = sanitizeText('<a href="javascript:alert(1)">click</a>');
    expect(result).not.toContain("javascript:");
  });

  it("should neutralize vbscript: URIs in href", () => {
    const result = sanitizeText('<a href="vbscript:evil">click</a>');
    expect(result).not.toContain("vbscript:");
  });

  it("should neutralize data: URIs (non-image) in href", () => {
    const result = sanitizeText(
      '<a href="data:text/html,<script>alert(1)</script>">click</a>',
    );
    expect(result).not.toContain("data:text/html");
  });

  it("should neutralize javascript: URIs in src", () => {
    const result = sanitizeText('<img src="javascript:alert(1)">');
    expect(result).not.toContain("javascript:");
  });

  // --- Control character removal ---

  it("should strip null bytes", () => {
    expect(sanitizeText("hello\x00world")).toBe("helloworld");
  });

  it("should strip control characters", () => {
    expect(sanitizeText("hello\x01\x02\x03world")).toBe("helloworld");
  });

  it("should preserve tabs, newlines, and carriage returns", () => {
    expect(sanitizeText("hello\tworld\nfoo\rbar")).toBe("hello\tworld\nfoo\rbar");
  });

  // --- HTML comment removal ---

  it("should strip HTML comments", () => {
    expect(sanitizeText("before<!-- comment -->after")).toBe("beforeafter");
  });

  it("should strip conditional comments", () => {
    const input = "<!--[if IE]><script>evil</script><![endif]-->";
    expect(sanitizeText(input)).toBe("");
  });

  it("should strip multiline comments", () => {
    const input = "before<!--\nmultiline\ncomment\n-->after";
    expect(sanitizeText(input)).toBe("beforeafter");
  });

  // --- Nested / evasion attempts ---

  it("should handle nested dangerous tags after stripping", () => {
    // After stripping inner <script>, the outer fragments might reassemble
    const input = "<scr<script>alert(1)</script>ipt>alert(2)</script>";
    const result = sanitizeText(input);
    expect(result).not.toContain("<script");
    expect(result).not.toContain("</script");
  });

  it("should handle multiple injection vectors in one string", () => {
    const input =
      'Hello <script>evil()</script> <img onerror="alert(1)" src="x"> <a href="javascript:void(0)">link</a>';
    const result = sanitizeText(input);
    expect(result).not.toContain("<script");
    expect(result).not.toContain("onerror");
    expect(result).not.toContain("javascript:");
  });
});

describe("sanitizeId", () => {
  it("should pass through valid UUIDs", () => {
    expect(sanitizeId("550e8400-e29b-41d4-a716-446655440000")).toBe(
      "550e8400-e29b-41d4-a716-446655440000",
    );
  });

  it("should pass through colon-separated IDs", () => {
    expect(sanitizeId("msg:12345")).toBe("msg:12345");
  });

  it("should strip HTML from IDs", () => {
    expect(sanitizeId('<script>alert(1)</script>')).toBe("scriptalert1script");
  });

  it("should strip spaces and special characters", () => {
    expect(sanitizeId("id with spaces & <stuff>")).toBe("idwithspacesstuff");
  });
});

describe("sanitizeEnvelope", () => {
  it("should sanitize content.text", () => {
    const envelope = envelopeFactory.build({
      content: envelopeContentFactory.build({
        text: 'Hello <script>alert("xss")</script> world',
      }),
    });

    const result = sanitizeEnvelope(envelope);
    expect(result.content.text).toBe("Hello  world");
  });

  it("should sanitize card title, body, and footer", () => {
    const envelope = envelopeFactory.build({
      rich: {
        card: {
          title: '<img onerror="alert(1)" src="x">Title',
          body: '<script>steal()</script>Body',
          footer: '<iframe src="evil">Footer</iframe>',
        },
      },
    });

    const result = sanitizeEnvelope(envelope);
    expect(result.rich!.card!.title).toBe('<img src="x">Title');
    expect(result.rich!.card!.body).toBe("Body");
    expect(result.rich!.card!.footer).toBe("Footer");
  });

  it("should sanitize poll name and options", () => {
    const envelope = envelopeFactory.build({
      rich: {
        poll: {
          name: '<script>evil()</script>Favorite?',
          options: ["Safe", '<img onerror="x" src="y">Bad', "Also safe"],
        },
      },
    });

    const result = sanitizeEnvelope(envelope);
    expect(result.rich!.poll!.name).toBe("Favorite?");
    expect(result.rich!.poll!.options).toEqual(["Safe", '<img src="y">Bad', "Also safe"]);
  });

  it("should sanitize action labels and values", () => {
    const envelope = envelopeFactory.build({
      rich: {
        actions: [
          { label: '<script>x</script>Click me', value: '<script>y</script>action-1' },
        ],
      },
    });

    const result = sanitizeEnvelope(envelope);
    expect(result.rich!.actions![0]!.label).toBe("Click me");
    expect(result.rich!.actions![0]!.value).toBe("action-1");
  });

  it("should sanitize location name and address", () => {
    const envelope = envelopeFactory.build({
      rich: {
        location: {
          latitude: 32.08,
          longitude: 34.78,
          name: '<script>x</script>Tel Aviv',
          address: '<img onerror="evil()" src="x">Rothschild Blvd',
        },
      },
    });

    const result = sanitizeEnvelope(envelope);
    expect(result.rich!.location!.name).toBe("Tel Aviv");
    expect(result.rich!.location!.address).toBe('<img src="x">Rothschild Blvd');
  });

  it("should sanitize reactTo as an ID", () => {
    const envelope = envelopeFactory.build({
      rich: {
        reactTo: 'msg-123<script>alert(1)</script>',
      },
    });

    const result = sanitizeEnvelope(envelope);
    expect(result.rich!.reactTo).toBe("msg-123scriptalert1script");
  });

  it("should not modify media fields", () => {
    const envelope = envelopeFactory.build({
      media: {
        audio: { data: "<script>not-real-b64</script>", mime: "audio/aiff" },
      },
    });

    const result = sanitizeEnvelope(envelope);
    expect(result.media!.audio!.data).toBe("<script>not-real-b64</script>");
  });

  it("should not modify routing fields", () => {
    const envelope = envelopeFactory.build({
      routing: {
        clientId: "<script>evil</script>",
        sessionId: "session-123",
      },
    });

    const result = sanitizeEnvelope(envelope);
    expect(result.routing!.clientId).toBe("<script>evil</script>");
  });

  it("should not mutate the input envelope", () => {
    const original: ArqitectEnvelope = {
      content: { text: '<script>alert(1)</script>Hello', markdown: false, tone: "neutral" },
    };
    const originalText = original.content.text;

    sanitizeEnvelope(original);
    expect(original.content.text).toBe(originalText);
  });

  it("should handle envelope with no rich field", () => {
    const envelope = envelopeFactory.build({ rich: undefined });
    const result = sanitizeEnvelope(envelope);
    expect(result.rich).toBeUndefined();
  });

  it("should handle envelope with partial rich (only location)", () => {
    const envelope = envelopeFactory.build({
      rich: {
        location: { latitude: 0, longitude: 0, name: "Safe place" },
      },
    });

    const result = sanitizeEnvelope(envelope);
    expect(result.rich!.location!.name).toBe("Safe place");
    expect(result.rich!.card).toBeUndefined();
  });
});
