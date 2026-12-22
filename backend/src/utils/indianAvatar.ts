const FEMALE_AVATARS = [
  '/avatars/indian-f1.jpg',
  '/avatars/indian-f2.jpg',
  '/avatars/indian-f3.jpg',
  '/avatars/indian-f4.jpg',
  '/avatars/indian-f5.jpg',
];

const MALE_AVATARS = [
  '/avatars/indian-m1.jpg',
  '/avatars/indian-m2.jpg',
  '/avatars/indian-m3.jpg',
  '/avatars/indian-m4.jpg',
  '/avatars/indian-m5.jpg',
];

const FEMALE_FIRST_NAMES = new Set([
  'pranitha',
  'pragathi',
  'monalisa',
  'bhavya',
  'mahitha',
  'neha',
  'shradda',
  'shraddha',
  'khushi',
  'varshitha',
  'amulya',
  'keerthana',
  'aishwarya',
  'anjali',
  'divya',
  'diya',
  'harshitha',
  'tejaswini',
  'sowmya',
  'lakshmi',
  'meenakshi',
  'meera',
  'sravani',
  'sindhu',
  'pavani',
  'sahithi',
  'swathi',
  'shravya',
  'sandhya',
  'lasya',
  'anusha',
  'sushmitha',
  'vyshnavi',
  'vaishnavi',
  'ramya',
  'saripudi',
]);

const MALE_FIRST_NAMES = new Set([
  'srinivas',
  'nithin',
  'nitish',
  'mohith',
  'sai',
  'aditya',
  'vamsi',
  'karthikeya',
  'venkatesh',
  'chaitanya',
  'goutham',
  'harshavardhan',
  'pavan',
  'kiran',
  'karthik',
  'manoj',
  'naveen',
  'praveen',
  'rakesh',
  'raghavendra',
  'tarun',
  'siddharth',
  'surya',
  'hemanth',
  'aravind',
  'abhinav',
  'lokesh',
  'danish',
]);

/**
 * Picks a deterministic realistic Indian corporate portrait path from /avatars/
 * matching South Indian first names so every profile renders an appropriate local portrait.
 */
export function pickIndianAvatar(firstName?: string, lastName?: string): string {
  const first = (firstName || '').trim().toLowerCase().split(/\s+/)[0] || '';
  const full = `${firstName || ''} ${lastName || ''}`.trim();

  let hash = 0;
  for (let i = 0; i < full.length; i++) {
    hash = full.charCodeAt(i) + ((hash << 5) - hash);
  }
  const absHash = Math.abs(hash);

  if (FEMALE_FIRST_NAMES.has(first)) {
    return FEMALE_AVATARS[absHash % FEMALE_AVATARS.length];
  }
  if (MALE_FIRST_NAMES.has(first)) {
    return MALE_AVATARS[absHash % MALE_AVATARS.length];
  }

  const likelyFemale =
    /[ai]$/i.test(first) &&
    !/(karthikeya|chaitanya|surya|aditya|raghavendra|sai|naidu|babu|raju|sharma|verma)$/i.test(first);
  const pool = likelyFemale ? FEMALE_AVATARS : MALE_AVATARS;
  return pool[absHash % pool.length];
}
