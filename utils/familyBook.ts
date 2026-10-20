import { FamilyTreeData, Gender, Person } from '../types';
import { describeLifespan } from './calculateAge';
import { deathLunarOf, formatDate, isFullDate, lifeYears } from './dates';
import { splitNameNote } from './familyRoles';
import { getWeddingDate } from './marriage';
import { formatLunarDate, isoToLunar } from './lunarCalendar';
import { childrenIndex, getGenerations } from './relationshipPath';
import { escapeHtml as esc } from './print';

/**
 * The family as a printable book (sổ gia phả): a cover, then one chapter per generation with
 * an entry for every descendant of the founder — dates with their lunar equivalent, giỗ,
 * parents, spouses, children, grave and altar, biography. Spouses who married in are described
 * in their partner's entry. Each descendant gets a code "generation.number" (e.g. 3.5) used to
 * refer to parents and children.
 */

const byBirth = (a: Person, b: Person) => (a.birthDate ?? '9999').localeCompare(b.birthDate ?? '9999');
/** "ông"/"bà" before a parent's name, unless the name already starts with a form of address. */
const honorific = (p: Person) =>
  /^(ông|bà|cụ|cô|chú|bác|cậu|dì|anh|chị|em)\s/i.test(p.name) ? '' : p.gender === Gender.Female ? 'bà ' : p.gender === Gender.Male ? 'ông ' : '';

const dateWithLunar = (value: string | undefined, approx?: boolean) => {
  if (!value) return '';
  const lunar = isFullDate(value) ? isoToLunar(value) : null;
  return `${formatDate(value, approx)}${lunar ? ` (âm lịch ${formatLunarDate(lunar)})` : ''}`;
};

export const buildFamilyBook = (data: FamilyTreeData, roles: Record<string, string>, printedOn: Date = new Date()): string => {
  const { people, places, rootId } = data;
  const root = rootId ? people[rootId] : undefined;
  const generations = getGenerations(people, rootId);
  const children = childrenIndex(people);

  // Descendants in family order: generation by generation, each family's children by birth.
  const order: string[] = [];
  if (root) {
    const seen = new Set([root.id]);
    for (let head = 0, queue = [root.id]; head < queue.length; head++) {
      order.push(queue[head]);
      (children.get(queue[head]) ?? []).map((id) => people[id]).sort(byBirth).forEach((c) => {
        if (!seen.has(c.id)) { seen.add(c.id); queue.push(c.id); }
      });
    }
  }
  const byGeneration = new Map<number, Person[]>();
  order.forEach((id) => {
    const g = generations.get(id) ?? 0;
    const list = byGeneration.get(g);
    if (list) list.push(people[id]); else byGeneration.set(g, [people[id]]);
  });
  const code = new Map<string, string>();
  [...byGeneration.entries()].forEach(([g, list]) => list.forEach((p, i) => code.set(p.id, `${g}.${i + 1}`)));

  const ref = (p: Person | undefined) => (p ? `${esc(splitNameNote(p.name).main)}${code.has(p.id) ? ` <span class="ref">[${code.get(p.id)}]</span>` : ''}` : '');
  const parentsLine = (p: Person) => {
    const parts: string[] = [];
    const birth = [p.fatherId, p.motherId].map((id) => (id ? people[id] : undefined)).filter((x): x is Person => !!x);
    const adoptive = [p.adoptiveFatherId, p.adoptiveMotherId].map((id) => (id ? people[id] : undefined)).filter((x): x is Person => !!x);
    const word = p.gender === Gender.Female ? 'Con gái' : p.gender === Gender.Male ? 'Con trai' : 'Con';
    if (birth.length) parts.push(`${word} của ${birth.map((x) => `${honorific(x)}${ref(x)}`).join(' và ')}.`);
    if (adoptive.length) parts.push(`${word} nuôi của ${adoptive.map((x) => `${honorific(x)}${ref(x)}`).join(' và ')}.`);
    return parts.join(' ');
  };
  const lifeLine = (p: Person) => {
    const parts: string[] = [];
    if (p.birthDate) parts.push(`Sinh ${dateWithLunar(p.birthDate, p.birthDateApprox)}`);
    if (p.deathDate) parts.push(`mất ${dateWithLunar(p.deathDate, p.deathDateApprox)}`);
    else if (p.deceased || p.deathLunar) parts.push('đã mất, không rõ ngày');
    const lunar = deathLunarOf(p);
    if (lunar) parts.push(`giỗ ngày ${formatLunarDate(lunar, false)} âm lịch`);
    const lifespan = describeLifespan(p);
    if (lifespan && /\d/.test(lifespan)) parts.push(lifespan.toLowerCase());
    return parts.length ? `${parts.join(', ').replace(/^./, (c) => c.toUpperCase())}.` : '';
  };
  const memorialLine = (p: Person) => {
    const parts: string[] = [];
    const cemetery = p.burial?.placeId ? places[p.burial.placeId] : undefined;
    const grave = [cemetery?.name, p.burial?.plot, p.burial?.graveType].filter(Boolean).join(', ');
    if (grave) parts.push(`Mộ: ${esc(grave)}.`);
    if (p.burial?.reburialDate) parts.push(`Cải táng ${formatDate(p.burial.reburialDate)}.`);
    const hall = p.worship?.placeId ? places[p.worship.placeId] : undefined;
    const keeper = p.worship?.caretakerId ? people[p.worship.caretakerId] : undefined;
    if (hall || keeper) parts.push(`Thờ ${hall ? `tại ${esc(hall.name)}` : ''}${keeper ? `${hall ? ', ' : ''}${esc(keeper.name)} giữ hương hỏa` : ''}.`);
    return parts.join(' ');
  };

  const entry = (p: Person) => {
    const role = roles[p.id];
    const spouses = (p.spouseIds ?? []).map((id) => people[id]).filter((s): s is Person => !!s);
    const kids = (children.get(p.id) ?? []).map((id) => people[id]).sort(byBirth);
    const lines = [
      parentsLine(p),
      lifeLine(p),
      p.branch ? `Thuộc ${esc(p.branch)}.` : '',
      ...spouses.map((s) => {
        const wedding = getWeddingDate(p, s);
        const word = s.gender === Gender.Female ? 'Vợ' : s.gender === Gender.Male ? 'Chồng' : 'Vợ/chồng';
        const details = [lifeYears(s) && `(${lifeYears(s)})`, wedding && `cưới ${formatDate(wedding)}`, deathLunarOf(s) && `giỗ ${formatLunarDate(deathLunarOf(s)!, false)} âm lịch`].filter(Boolean).join(', ');
        return `${word}: ${ref(s)}${details ? ` ${details}` : ''}.`;
      }),
      kids.length ? `Con (${kids.length}): ${kids.map((c) => `${ref(c)}${c.adoptiveFatherId === p.id || c.adoptiveMotherId === p.id ? ' (con nuôi)' : ''}`).join(', ')}.` : '',
      memorialLine(p),
    ].filter(Boolean);
    return `<article class="entry">
<h3><span class="code">${code.get(p.id)}</span> ${esc(splitNameNote(p.name).main)}${role ? ` <small>${esc(role)}</small>` : ''}</h3>
${lines.map((l) => `<p>${l}</p>`).join('\n')}
${p.bio ? `<p class="bio">${esc(p.bio).replace(/\n/g, '<br>')}</p>` : ''}
</article>`;
  };

  const title = root ? `Gia phả dòng họ ${splitNameNote(root.name).main}` : 'Gia phả';
  const generationsHtml = [...byGeneration.entries()].sort(([a], [b]) => a - b).map(([g, list]) => `<section class="generation">
<h2>Đời thứ ${g} <small>${list.length} người</small></h2>
${list.map(entry).join('\n')}
</section>`).join('\n');
  const total = Object.keys(people).length;

  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>${esc(title)}</title>
<style>
@page { size: A4; margin: 18mm 16mm; }
/* Not Georgia: it lacks Vietnamese letters such as ấ, which then print with detached accents. */
body { margin: 0; font-family: 'Noto Serif', 'Times New Roman', 'Liberation Serif', serif; font-size: 11pt; line-height: 1.45; color: #1f2937; }
.cover { height: 240mm; display: flex; flex-direction: column; justify-content: center; text-align: center; break-after: page; }
.cover h1 { font-size: 30pt; margin: 0 0 8mm; color: #7f1d1d; letter-spacing: .5px; }
.cover p { margin: 2mm 0; font-size: 12pt; }
.cover .toc { margin: 12mm auto 0; text-align: left; font-size: 11pt; columns: 2; max-width: 120mm; }
.generation { break-before: page; }
.generation:first-of-type { break-before: auto; }
h2 { font-size: 17pt; color: #7f1d1d; border-bottom: 1.5px solid #b45309; padding-bottom: 2mm; margin: 0 0 4mm; }
h2 small { font-size: 10pt; color: #6b7280; font-weight: normal; }
.entry { break-inside: avoid; border-left: 3px solid #f59e0b; padding: 1mm 0 1mm 4mm; margin: 0 0 5mm; }
.entry h3 { font-size: 12.5pt; margin: 0 0 1mm; }
.entry h3 small { font-weight: normal; font-style: italic; color: #6b7280; font-size: 10pt; }
.entry p { margin: 0.6mm 0; }
.code { display: inline-block; min-width: 10mm; font-family: system-ui, sans-serif; font-size: 9pt; color: #92400e; background: #fef3c7; border-radius: 3px; padding: 0 1.5mm; margin-right: 1mm; }
.ref { font-family: system-ui, sans-serif; font-size: 8.5pt; color: #92400e; }
.bio { font-style: italic; color: #4b5563; }
</style></head><body>
<div class="cover">
<h1>${esc(title)}</h1>
${root ? `<p>Thủy tổ: ${esc(root.name)}${lifeYears(root) ? ` (${lifeYears(root)})` : ''}</p>` : ''}
<p>${order.length} người thuộc dòng họ, ${byGeneration.size} đời · ${total} người trong gia phả kể cả dâu, rể</p>
<p>In ngày ${formatDate(`${printedOn.getFullYear()}-${String(printedOn.getMonth() + 1).padStart(2, '0')}-${String(printedOn.getDate()).padStart(2, '0')}`)}</p>
<div class="toc">${[...byGeneration.entries()].sort(([a], [b]) => a - b).map(([g, list]) => `<div>Đời thứ ${g}: ${list.length} người</div>`).join('')}</div>
</div>
${generationsHtml}
</body></html>`;
};
