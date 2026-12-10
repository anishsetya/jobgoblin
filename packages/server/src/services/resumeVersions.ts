// Helpers for resume versions: the header printed at the top (built by code from the contact section, never
// by a run), the look it prints in (the standard template, or the person's own layout), the version id that
// covers body + header + look (D18), and a short id that never clashes.
// Spec: ARCHITECTURE.md sections 5.6, 8.4 and decision D18.
import type { ContactSection, ResumeBody, ResumeHeader, ResumeShortId, ResumeStyle, ResumeVersion, ResumeVersionId } from "@jobgoblin/schemas";
import { TODO } from "@jobgoblin/schemas";
import { headerHash, resumeVersionId, shortVersionId, SHORT_ID_LENGTH } from "@jobgoblin/core";
import { STYLED_TEMPLATE_VERSION, TEMPLATE_VERSION } from "@jobgoblin/render";
import { getResumeLayout, getResumeStyle, getResumeVersionByShortId, type Database } from "@jobgoblin/storage";

function valueOrEmpty(value: string | undefined): string {
  return value === undefined || value === TODO ? "" : value.trim();
}

// A contact value still marked TODO is left blank, so a draft never prints the word "TODO" at the top.
// (Approval is refused while a required value is missing, so an approved resume never has a blank one.)
export function buildResumeHeader(contact: ContactSection): ResumeHeader {
  const links = [contact.linkedin, contact.github, contact.portfolio]
    .map(valueOrEmpty)
    .filter((link) => link !== "");
  return {
    fullName: valueOrEmpty(contact.fullName),
    email: valueOrEmpty(contact.email),
    phone: valueOrEmpty(contact.phone),
    location: valueOrEmpty(contact.location),
    links,
  };
}

// How a resume prints: a template version, and for the person's own layout (t3) the style it was made with.
// `style` is the stored style itself, which the renderer needs; `styleId` is what the version id covers.
export type ResumeLook = { templateVersion: string; styleId: string | null; style: ResumeStyle | null };

export const STANDARD_LOOK: ResumeLook = { templateVersion: TEMPLATE_VERSION, styleId: null, style: null };

// The look new resumes get: the person's own layout when they chose it and a style was read from their upload.
export function currentLook(db: Database): ResumeLook {
  const { layout, style } = getResumeLayout(db);
  if (layout !== "original" || style === null) return STANDARD_LOOK;
  return { templateVersion: STYLED_TEMPLATE_VERSION, styleId: style.id, style: style.style };
}

// The look a saved version prints in. A resume in the person's layout keeps the style it was made with, so it prints
// as it was reviewed even after a new upload. A standard one prints with the current standard template.
export function lookOf(db: Database, version: ResumeVersion): ResumeLook {
  if (version.templateVersion !== STYLED_TEMPLATE_VERSION || version.styleId === null) return STANDARD_LOOK;
  const stored = getResumeStyle(db, version.styleId);
  if (stored === null) return STANDARD_LOOK; // can't happen: the version's style_id is a foreign key
  return { templateVersion: STYLED_TEMPLATE_VERSION, styleId: stored.id, style: stored.style };
}

// The id this body would have with this header and look. A new phone number gives a new id (decision D18).
export function versionIdFor(body: ResumeBody, header: ResumeHeader, look: ResumeLook = STANDARD_LOOK): ResumeVersionId {
  return resumeVersionId(body, headerHash(header), look.templateVersion, look.styleId);
}

// "r-" and 8 hex characters, or longer in the very rare case another version already has those 8.
export function chooseShortId(db: Database, versionId: ResumeVersionId): ResumeShortId {
  for (let length = SHORT_ID_LENGTH; length <= 64; length += 2) {
    const shortId = shortVersionId(versionId, length);
    const owner = getResumeVersionByShortId(db, shortId);
    if (owner === null || owner.versionId === versionId) return shortId;
  }
  return versionId; // 64 characters cannot clash with a different id
}
