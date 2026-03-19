/**
 * Sanitization utilities to prevent XSS and prompt injection
 * in content flowing from the brain backend to client-side renderers.
 *
 * Uses a denylist approach: strips known dangerous HTML constructs while
 * preserving markdown formatting and safe HTML. Zero runtime dependencies.
 *
 * @remarks
 * Content inside markdown code blocks (backtick-fenced) that resembles
 * dangerous HTML (e.g. `<script>` as an example) will also be stripped.
 * This is an intentional security-over-fidelity trade-off.
 */

import type { ArqitectEnvelope, EnvelopeRich } from "./types.js";

// --- Constants ---

/** HTML tags that can execute scripts or load external resources. */
const DANGEROUS_TAGS_WITH_CONTENT = ["script", "style", "svg", "math"];
const DANGEROUS_TAGS_VOID = ["iframe", "object", "embed", "applet", "form", "base", "link", "meta"];

// --- Patterns (compiled once) ---

// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\x00-\x08\x0B\x0C\x0E-\x1F]/g;
const HTML_COMMENTS = /<!--[\s\S]*?-->/g;

const CONTENT_TAG_PATTERNS = DANGEROUS_TAGS_WITH_CONTENT.map(
  (tag) => new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}>`, "gi"),
);

const ALL_DANGEROUS_TAGS = [...DANGEROUS_TAGS_WITH_CONTENT, ...DANGEROUS_TAGS_VOID];
const ORPHAN_TAG_PATTERN = new RegExp(`<\\/?(${ALL_DANGEROUS_TAGS.join("|")})\\b[^>]*>`, "gi");

const EVENT_HANDLER_ATTR = /\s+on\w+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]*)/gi;
const DANGEROUS_URI =
  /(?<=(?:href|src|action)\s*=\s*(?:["']))(?:javascript|vbscript|data(?!:image\/)):[^"']*/gi;
const DANGEROUS_URI_UNQUOTED =
  /(?<=(?:href|src|action)\s*=\s*)(?:javascript|vbscript|data(?!:image\/)):[^\s>]*/gi;

/** Characters allowed in a message ID (reactTo field). */
const SAFE_ID_CHARS = /[^a-zA-Z0-9_\-:.]/g;

// --- Public API ---

/**
 * Strip dangerous HTML constructs from a string while preserving markdown.
 *
 * Removes: script/style/svg/math tags with content, iframe/object/embed/etc tags,
 * event handler attributes (onclick, onerror, …), dangerous URI schemes
 * (javascript:, vbscript:, data: except data:image/), HTML comments,
 * and control characters.
 *
 * @param input - Untrusted string to sanitize
 * @returns Sanitized string safe for HTML rendering
 */
export function sanitizeText(input: string): string {
  let result = input;

  // 1. Control characters (can break other patterns)
  result = result.replace(CONTROL_CHARS, "");

  // 2. HTML comments (can hide conditional execution)
  result = result.replace(HTML_COMMENTS, "");

  // 3. Dangerous tags with content (<script>...</script>, etc.)
  for (const pattern of CONTENT_TAG_PATTERNS) {
    result = result.replace(pattern, "");
  }

  // 4. Remaining/orphan dangerous tags (self-closing or unclosed)
  result = result.replace(ORPHAN_TAG_PATTERN, "");

  // 5. Event handler attributes from surviving tags
  result = result.replace(EVENT_HANDLER_ATTR, "");

  // 6. Dangerous URI schemes in href/src/action attributes
  result = result.replace(DANGEROUS_URI, "");
  result = result.replace(DANGEROUS_URI_UNQUOTED, "");

  // Second pass: catch nested/reconstructed tags after first strip
  for (const pattern of CONTENT_TAG_PATTERNS) {
    result = result.replace(pattern, "");
  }
  result = result.replace(ORPHAN_TAG_PATTERN, "");

  return result;
}

/**
 * Sanitize an identifier string (e.g. message ID for reactTo).
 * Strips any character that is not alphanumeric, underscore, hyphen, colon, or dot.
 *
 * @param input - Untrusted ID string
 * @returns Sanitized ID containing only safe characters
 */
export function sanitizeId(input: string): string {
  return input.replace(SAFE_ID_CHARS, "");
}

/**
 * Sanitize all user-visible string fields in a {@link ArqitectEnvelope}.
 *
 * Returns a new envelope (does not mutate the input). Applies {@link sanitizeText}
 * to text content, card fields, poll fields, action labels, and location names.
 * Media and routing fields are left untouched.
 *
 * @param envelope - Untrusted envelope from the brain backend
 * @returns New envelope with all renderable text fields sanitized
 */
export function sanitizeEnvelope(envelope: ArqitectEnvelope): ArqitectEnvelope {
  return {
    ...envelope,
    content: {
      ...envelope.content,
      text: sanitizeText(envelope.content.text),
    },
    rich: envelope.rich ? sanitizeRich(envelope.rich) : undefined,
  };
}

// --- Internals ---

function sanitizeRich(rich: EnvelopeRich): EnvelopeRich {
  const sanitized: EnvelopeRich = { ...rich };

  if (rich.location) {
    sanitized.location = {
      ...rich.location,
      name: rich.location.name ? sanitizeText(rich.location.name) : undefined,
      address: rich.location.address ? sanitizeText(rich.location.address) : undefined,
    };
  }

  if (rich.card) {
    sanitized.card = {
      title: sanitizeText(rich.card.title),
      body: sanitizeText(rich.card.body),
      footer: rich.card.footer ? sanitizeText(rich.card.footer) : undefined,
    };
  }

  if (rich.poll) {
    sanitized.poll = {
      ...rich.poll,
      name: sanitizeText(rich.poll.name),
      options: rich.poll.options.map(sanitizeText),
    };
  }

  if (rich.actions) {
    sanitized.actions = rich.actions.map((action) => ({
      label: sanitizeText(action.label),
      value: sanitizeText(action.value),
    }));
  }

  if (rich.reactTo) {
    sanitized.reactTo = sanitizeId(rich.reactTo);
  }

  return sanitized;
}
