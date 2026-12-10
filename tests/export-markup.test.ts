import { describe, expect, it } from 'vitest';
import { cleanOrphanMarkup, htmlBlocks } from '../lib/export-markup';

describe('letter export markup cleanup', () => {
  const cases: [string, string][] = [
  [
    "<p>p style=\"text-align: left;\">Dear Vijay,</p>",
    "<p>Dear Vijay,</p>"
  ],
  [
    "<p>p style=&quot;text-align: left;&quot;&gt;Dear Vijay,</p>",
    "<p>Dear Vijay,</p>"
  ],
  [
    "<p>&lt;p style=&quot;text-align: left;&quot;&gt;Dear Vijay,</p>",
    "<p>Dear Vijay,</p>"
  ],
  [
    "<p>&amp;lt;p style=&amp;quot;text-align: left;&amp;quot;&amp;gt;Dear Vijay,</p>",
    "<p>Dear Vijay,</p>"
  ],
  [
    "<p style=\"text-align: right;\"><strong>Subject</strong></p><p>Dear Vijay,</p>",
    "<p style=\"text-align: right;\"><strong>Subject</strong></p><p>Dear Vijay,</p>"
  ],
  [
    "<p>Terms: A &amp; B. Pay is 4,80,000.</p>",
    "<p>Terms: A &amp; B. Pay is 4,80,000.</p>"
  ],
  [
    "<p>Dear Vijay, /p></p>",
    "<p>Dear Vijay, </p>"
  ],
  [
    "<p><span style=\"font-size: 12px;\">Name</span></p>",
    "<p><span style=\"font-size: 12px;\">Name</span></p>"
  ]
];
  it.each(cases)('cleans %s without altering real tags', (input, expected) => {
    expect(cleanOrphanMarkup(input)).toBe(expected);
  });
  it('does not print the reported alignment marker in PDF or Word text runs', () => {
    const html = '<p>p style="text-align: left;">Dear Vijay,</p><p style="text-align: right;"><strong>Subject: Offer Letter</strong></p>';
    const blocks = htmlBlocks(html);
    expect(blocks.map(b => b.text)).toEqual(['Dear Vijay,', 'Subject: Offer Letter']);
    expect(blocks.map(b => b.runs?.map(r => r.text).join(''))).toEqual(['Dear Vijay,', 'Subject: Offer Letter']);
    expect(blocks[1].align).toBe('right');
    expect(blocks[1].runs?.[0].bold).toBe(true);
  });
  it('keeps inline text but never prints span markup', () => {
    const blocks = htmlBlocks('<p><span style="font-size: 12px;"><strong>Dear Vijay,</strong></span></p>');
    expect(blocks[0].runs?.map(r => r.text).join('')).toBe('Dear Vijay,');
    expect(blocks[0].runs?.[0].bold).toBe(true);
  });
  it('preserves intentional empty paragraphs', () => {
    expect(htmlBlocks('<p><br></p><p>Dear Vijay,</p>')[0].kind).toBe('spacer');
  });
});
