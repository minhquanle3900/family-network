import { FamilyTreeData, Gender, People } from '../types';
import { applySampleBurials } from './sampleBurials';

/** A made-up three-branch clan for trying the app out; marked `isSample` so it is never mistaken for real data. */
export const createSampleData = (): FamilyTreeData => {
  const people: People = {
    // --- TỔ TIÊN ---
    '1': { id: '1', name: 'Cụ Tổ Chung', gender: Gender.Male, spouseIds: ['2'], birthDate: '1850', birthDateApprox: true, deathDate: '1920', deathLunar: { day: 12, month: 3 }, photoUrl: 'https://picsum.photos/seed/1/100', bio: 'Người sáng lập ra dòng họ. Cụ là một nhà nho yêu nước, có công khai phá đất đai trong vùng.' },
    '2': { id: '2', name: 'Cụ Bà Tổ', gender: Gender.Female, spouseIds: ['1'], birthDate: '1855', birthDateApprox: true, deathDate: '1925', deathLunar: { day: 8, month: 10 }, photoUrl: 'https://picsum.photos/seed/2/100', bio: 'Vợ cả của Cụ Tổ, một người phụ nữ hiền thục, đảm đang, sinh được 3 người con trai.' },

    // --- CHI 1 (TRƯỞNG) ---
    '10': { id: '10', name: 'Ông Trưởng Chi 1', gender: Gender.Male, fatherId: '1', motherId: '2', spouseIds: ['11'], birthDate: '1880', deathDate: '1950-03-02', weddingDates: { '11': '1905-05-10' }, photoUrl: 'https://picsum.photos/seed/10/100', branch: 'Chi 1', bio: 'Con trai trưởng, kế nghiệp tổ tiên, quản lý gia sản và hương hỏa.' },
    '11': { id: '11', name: 'Bà Trưởng Chi 1', gender: Gender.Female, spouseIds: ['10'], weddingDates: { '10': '1905-05-10' }, birthDate: '1885', deathDate: '1960-08-21', photoUrl: 'https://picsum.photos/seed/11/100', branch: 'Chi 1' },
    
    '100': { id: '100', name: 'Bác Cả (Chi 1)', gender: Gender.Male, fatherId: '10', motherId: '11', spouseIds: ['101'], birthDate: '1910-04-05', deathDate: '1985-11-20', photoUrl: 'https://picsum.photos/seed/100/100', branch: 'Chi 1' },
    '101': { id: '101', name: 'Vợ Bác Cả', gender: Gender.Female, spouseIds: ['100'], birthDate: '1912', deceased: true, deathLunar: { day: 25, month: 12 }, photoUrl: 'https://picsum.photos/seed/101/100', branch: 'Chi 1' },
    
    '102': { id: '102', name: 'Cô Hai (Chi 1)', gender: Gender.Female, fatherId: '10', motherId: '11', spouseIds: ['201'], weddingDates: { '201': '1938-03-20' }, birthDate: '1915', deathDate: '1990', deathDateApprox: true, photoUrl: 'https://picsum.photos/seed/102/100', branch: 'Chi 1', bio: 'Kết hôn với con trai của Chi 2, thắt chặt tình cảm hai chi.' },

    '1000': { id: '1000', name: 'Anh A (Cháu Đích Tôn)', gender: Gender.Male, fatherId: '100', motherId: '101', spouseIds: ['1001'], birthDate: '1940-08-20', weddingDates: { '1001': '1965-11-15' }, photoUrl: 'https://picsum.photos/seed/1000/100', branch: 'Chi 1' },
    '1001': { id: '1001', name: 'Vợ Anh A', gender: Gender.Female, spouseIds: ['1000'], weddingDates: { '1000': '1965-11-15' }, birthDate: '1942-03-08', photoUrl: 'https://picsum.photos/seed/1001/100', branch: 'Chi 1' },
    
    '10000': { id: '10000', name: 'Bé X (Chắt)', gender: Gender.Male, fatherId: '1000', motherId: '1001', birthDate: '1970-10-12', photoUrl: 'https://picsum.photos/seed/10000/100', branch: 'Chi 1' },
    
    // Example of an adopted child
    '1020': { id: '1020', name: 'Anh B (Con nuôi)', gender: Gender.Male, adoptiveFatherId: '201', adoptiveMotherId: '102', birthDate: '1945', birthDateApprox: true, photoUrl: 'https://picsum.photos/seed/1020/100', bio: 'Là con nuôi của Cô Hai (Chi 1) và Chú Ba (Chi 2).'},

    // --- CHI 2 (THỨ) ---
    '20': { id: '20', name: 'Ông Trưởng Chi 2', gender: Gender.Male, fatherId: '1', motherId: '2', spouseIds: ['21', '22'], birthDate: '1882', deathDate: '1955-12-01', photoUrl: 'https://picsum.photos/seed/20/100', branch: 'Chi 2', bio: 'Có hai đời vợ. Bà cả mất sớm, sau đó ông lấy bà hai.' },
    '21': { id: '21', name: 'Bà Cả (Chi 2)', gender: Gender.Female, spouseIds: ['20'], birthDate: '1888', deathDate: '1930', deathLunar: { day: 3, month: 7 }, photoUrl: 'https://picsum.photos/seed/21/100', branch: 'Chi 2' },
    '22': { id: '22', name: 'Bà Hai (Chi 2)', gender: Gender.Female, spouseIds: ['20'], birthDate: '1900', deathDate: '1970-04-18', photoUrl: 'https://picsum.photos/seed/22/100', branch: 'Chi 2' },

    '200': { id: '200', name: 'Chú Ba (Con bà Cả)', gender: Gender.Male, fatherId: '20', motherId: '21', spouseIds: ['2001'], birthDate: '1918', deathDate: '1972-07-27', photoUrl: 'https://picsum.photos/seed/200/100', branch: 'Chi 2' },
    '2001': { id: '2001', name: 'Vợ Chú Ba', gender: Gender.Female, spouseIds: ['200'], birthDate: '1920', deathDate: '2001-01-15', photoUrl: 'https://picsum.photos/seed/2001/100', branch: 'Chi 2' },
    
    '201': { id: '201', name: 'Rể Chi 1 (từ Chi 2)', gender: Gender.Male, spouseIds: ['102'], fatherId: '20', motherId: '21', birthDate: '1914', deathDate: '1980-05-05', weddingDates: { '102': '1938-03-20' }, photoUrl: 'https://picsum.photos/seed/201/100', branch: 'Chi 2', bio: 'Là con của Ông Trưởng Chi 2, cưới Cô Hai của Chi 1.' },
    
    '202': { id: '202', name: 'Dì Tư (Con bà Hai)', gender: Gender.Female, fatherId: '20', motherId: '22', birthDate: '1932-06-10', photoUrl: 'https://picsum.photos/seed/202/100', branch: 'Chi 2' },

    '2000': { id: '2000', name: 'Anh C (Cháu Chi 2)', gender: Gender.Male, fatherId: '200', motherId: '2001', spouseIds: ['302'], birthDate: '1950-02-12', photoUrl: 'https://picsum.photos/seed/2000/100', branch: 'Chi 2', bio: 'Lấy em họ bên Chi 3.' },

    // --- CHI 3 (ÚT) ---
    '30': { id: '30', name: 'Ông Út Chi 3', gender: Gender.Male, fatherId: '1', motherId: '2', spouseIds: ['31'], birthDate: '1890', deathDate: '1965-06-30', photoUrl: 'https://picsum.photos/seed/30/100', branch: 'Chi 3' },
    '31': { id: '31', name: 'Bà Út Chi 3', gender: Gender.Female, spouseIds: ['30'], birthDate: '1895', deathDate: '1975-02-11', photoUrl: 'https://picsum.photos/seed/31/100', branch: 'Chi 3' },
    
    '300': { id: '300', name: 'Chú Năm (Chi 3)', gender: Gender.Male, fatherId: '30', motherId: '31', birthDate: '1925', deathDate: '2008-09-09', photoUrl: 'https://picsum.photos/seed/300/100', branch: 'Chi 3' },
    '302': { id: '302', name: 'Chị D (Cháu Chi 3)', gender: Gender.Female, fatherId: '30', motherId: '31', spouseIds: ['2000'], birthDate: '1952-09-03', photoUrl: 'https://picsum.photos/seed/302/100', branch: 'Chi 3', bio: 'Lấy anh họ bên Chi 2.' },
  };

  // Graves, cemetery and ancestral halls for the sample family (see utils/sampleBurials.ts).
  return { ...applySampleBurials({ people, places: {}, rootId: '1' }).data, isSample: true };
};
