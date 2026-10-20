import { describe, expect, it } from 'vitest';
import { Gender } from '../types';
import { buildFamilyBook } from '../utils/familyBook';
import { computeFamilyRoles } from '../utils/familyRoles';
import { createSampleData } from '../utils/sampleData';
import { familyData } from './fixtures';

describe('buildFamilyBook', () => {
  const sample = createSampleData();
  const html = buildFamilyBook(sample, computeFamilyRoles(sample.people, sample.rootId), new Date(2026, 9, 20));

  it('has a cover and one chapter per generation', () => {
    expect(html).toContain('<h1>Gia phả dòng họ Cụ Tổ Chung</h1>');
    expect(html).toContain('In ngày 20/10/2026');
    expect(html.match(/<section class="generation">/g)).toHaveLength(5);
    // Descendants only: spouses who married in are described in their partner's entry.
    expect(html).toContain('Đời thứ 3 <small>7 người</small>');
  });

  it('numbers descendants and refers to parents and children by number', () => {
    expect(html).toContain('<span class="code">1.1</span> Cụ Tổ Chung');
    expect(html).toMatch(/Con trai của Cụ Tổ Chung <span class="ref">\[1\.1\]<\/span> và Cụ Bà Tổ/);
    expect(html).toMatch(/Con \(3\): Ông Trưởng Chi 1 <span class="ref">\[2\.\d\]<\/span>/);
  });

  it('gives dates with the lunar calendar, the giỗ, spouses, graves and altars', () => {
    expect(html).toMatch(/Sinh 20\/08\/1940 \(âm lịch [^)]+\)/);
    expect(html).toContain('giỗ ngày 12/3 âm lịch');
    expect(html).toMatch(/Vợ: Cụ Bà Tổ/);
    expect(html).toContain('Mộ: Nghĩa trang dòng họ (mẫu), Khu A, mộ tổ, Mộ xây.');
    expect(html).toMatch(/Thờ tại Nhà thờ họ \(từ đường\), Anh A \(Cháu Đích Tôn\) giữ hương hỏa\./);
    // No "ông Ông …": names that already start with a form of address keep it alone.
    expect(html).not.toMatch(/ông Ông|bà Bà/);
  });

  it('escapes text typed by users', () => {
    const data = familyData();
    data.people.con = { ...data.people.con, name: '<script>alert(1)</script>', bio: 'a & b' };
    const book = buildFamilyBook(data, {});
    expect(book).not.toContain('<script>alert');
    expect(book).toContain('&lt;script&gt;');
    expect(book).toContain('a &amp; b');
  });

  it('marks adopted children', () => {
    const data = familyData();
    data.people.nuoi = { id: 'nuoi', name: 'Con Nuôi', gender: Gender.Male, adoptiveFatherId: 'cha' };
    expect(buildFamilyBook(data, {})).toMatch(/Con Nuôi <span class="ref">\[3\.\d\]<\/span> \(con nuôi\)/);
  });
});
