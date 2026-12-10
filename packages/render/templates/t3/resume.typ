// Resume template t3: the person's own layout. Every size, color, gap and the font come from the style read
// from the resume they uploaded (src/resumeLook.ts), so a tailored resume looks like theirs. One column, real
// text, no graphics except the rules under section titles (applicant tracking systems read it cleanly).
// Spec: ARCHITECTURE.md section 8.1 (the person's layout).
//
// HOW THIS FILE GETS ITS DATA
// As in t2: the whole resume, style included, is ONE JSON string in `sys.inputs.resume` (see src/styledView.ts).
// Values from JSON are printed as plain strings, so no text can turn into markup. Never build Typst source from
// resume text, and never call eval() on it.
//
// HOW THE SPACING WORKS
// The style gives every gap as a distance from one baseline to the next, as the PDF placed the lines. Text here
// is set with its top and bottom edges on the baseline, so a line takes no height of its own: a paragraph's
// leading is exactly the distance between its baselines, and a `v(x)` between two blocks puts their baselines
// exactly x apart. The page's top margin is where the name's baseline sits.

#let resume = json(bytes(sys.inputs.resume))
#let style = resume.style
#let pt(value) = value * 1pt

#set document(title: resume.documentTitle, author: resume.fullName, keywords: (resume.versionId,), date: none)

#set page(
  paper: style.paper,
  margin: (top: pt(style.margin.top), bottom: pt(style.margin.bottom), left: pt(style.margin.left), right: pt(style.margin.right)),
)

// The person's font, or the closest installed one; Libertinus Serif (bundled with Typst) for any missing letter.
// Ligatures are off so "fi" stays two letters for programs that read the text back out of the PDF.
#set text(
  font: (style.font.family, "Libertinus Serif"),
  size: pt(style.size.body),
  fill: rgb(style.color.body),
  tracking: style.font.tracking * 1em,
  top-edge: "baseline",
  bottom-edge: "baseline",
  lang: "en",
  ligatures: false,
)
#set par(leading: pt(style.gap.line), spacing: 0pt, justify: false)
#set block(spacing: 0pt)
#show link: it => it

// ---------------------------------------------------------------------------------------------
// Building blocks
// ---------------------------------------------------------------------------------------------

#let contact-line(items) = {
  let parts = items.map(item => if item.url == none { item.text } else { link(item.url, item.text) })
  let separator = text(fill: rgb(style.color.separator), style.header.separator)
  parts.join([ #separator ])
}

// A section title in the person's case and weight, with their rule under it when they have one.
#let section-title(title) = block(width: 100%, sticky: true, {
  let shown = if style.sectionTitle.uppercase { upper(title) } else { title }
  text(
    size: pt(style.size.sectionTitle),
    weight: if style.sectionTitle.bold { "bold" } else { "regular" },
    fill: rgb(style.color.sectionTitle),
    tracking: style.sectionTitle.at("tracking", default: 0) * 1em,
    shown,
  )
  if style.sectionTitle.rule {
    place(top + left, dy: pt(style.sectionTitle.ruleGap), line(length: 100%, stroke: pt(style.sectionTitle.ruleThickness) + rgb(style.color.rule)))
  }
})

#let detail(content) = text(size: pt(style.size.detail), fill: rgb(style.color.detail), content)

// A bullet or the summary: runs of text, the key phrases the person bolds inside strong(). The runs were split from
// the line by character ranges the truth trace checked (src/styledView.ts); each is printed as a plain string.
#let rich(runs) = runs.map(run => if run.bold { strong(run.text) } else { run.text }).join()

// One heading row: the left part wraps if it has to; the right part stays on one line at the right.
#let heading-row(main, aside) = grid(columns: (1fr, auto), column-gutter: 0.8em, align: (left + top, right + top), main, aside)

#let bullets(items) = {
  let marker-indent = pt(style.bullet.indent)
  let text-indent = pt(style.bullet.textIndent)
  for (index, item) in items.enumerate() {
    if index > 0 { v(pt(style.gap.bullet)) }
    block(width: 100%, inset: (left: text-indent), {
      place(top + left, dx: marker-indent - text-indent, style.bullet.marker)
      rich(item)
    })
  }
}

// A job, project or school. It never splits across pages, so a resume that is too long fails the page check
// instead of breaking an entry in two.
#let entry(item) = block(breakable: false, width: 100%, {
  let main = {
    strong(item.lead)
    if item.leadRest != "" { [#style.entry.separator#item.leadRest] }
  }
  heading-row(main, detail(item.right))
  if item.second != "" or item.secondRight != "" {
    v(pt(style.gap.line))
    heading-row(emph(item.second), detail(item.secondRight))
  }
  if item.bullets.len() > 0 {
    v(pt(style.gap.afterEntryHeading))
    bullets(item.bullets)
  }
})

#let entries(items) = for (index, item) in items.enumerate() {
  if index > 0 { v(pt(style.gap.entry)) }
  entry(item)
}

// Skills: a label column and the skills beside it (table), "Label: skills" lines (inline), or one list.
#let skills(groups) = {
  let unnamed = groups.len() == 1 and groups.at(0).label == ""
  if unnamed {
    groups.at(0).skills.join(", ")
  } else if style.skills.layout == "table" {
    grid(
      columns: (pt(style.skills.labelWidth), 1fr),
      row-gutter: pt(style.gap.bullet),
      ..groups.map(group => (strong(group.label), group.skills.join(", "))).flatten(),
    )
  } else {
    for (index, group) in groups.enumerate() {
      if index > 0 { v(pt(style.gap.bullet)) }
      block(width: 100%)[#strong(group.label + ":") #group.skills.join(", ")]
    }
  }
}

// ---------------------------------------------------------------------------------------------
// The page
// ---------------------------------------------------------------------------------------------

#let header-align = if style.header.align == "center" { center } else { left }

#align(header-align, {
  text(size: pt(style.size.name), weight: "bold", fill: rgb(style.color.name), resume.fullName)
  if resume.headline != none {
    v(pt(style.gap.afterName))
    text(
      size: pt(style.size.headline),
      weight: if style.header.headlineBold { "bold" } else { "regular" },
      fill: rgb(style.color.headline),
      resume.headline,
    )
    v(pt(style.gap.afterHeadline))
  } else {
    v(pt(style.gap.afterName))
  }
  text(size: pt(style.size.contact), fill: rgb(style.color.contact), contact-line(resume.contact))
})
#v(pt(style.gap.afterContact))

#for (index, section) in resume.sections.enumerate() {
  if index > 0 { v(pt(style.gap.beforeSection)) }
  section-title(section.title)
  v(pt(style.gap.afterSectionTitle))
  if section.kind == "summary" {
    block(width: 100%, rich(section.text))
  } else if section.kind == "skills" {
    skills(section.groups)
  } else {
    entries(section.entries)
  }
}
