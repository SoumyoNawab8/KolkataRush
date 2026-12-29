/**
 * What the crowd calls. After a change, run tools/record_crowd.mjs again: clips are kept by their place in this list, so new
 * ones go at the end. From JOKES.hurt on they tease a driver who hits things, from JOKES.losing on one who falls behind.
 */
export const PHRASES = [
  'সাবাশ!',
  'চলো, চলো, চলো!',
  'জোরে চালাও!',
  'এগিয়ে চলো!',
  'আরো জোরে!',
  'দারুণ! দারুণ!',
  'ওই যে, এসে গেছে!',
  'উফ, কী গাড়ি!',
  'চালিয়ে যাও ভাই!',
  'জিততেই হবে!',
  'হেব্বি!',
  'হুররে!',
  'ড্রাইভিং লাইসেন্সটা আসল, না নকল, দাদা?',
  'এটা গাড়ি দাদা, বুলডোজার নয়!',
  'ব্রেকটা কোন দিকে, জানেন তো দাদা?',
  'চোখটা একবার দেখিয়ে নিন, দাদা!',
  'গ্যারেজটা কিন্তু উল্টো দিকে, দাদা!',
  'দাদা ছেড়ে দিন, লুডো খেলুন!',
  'এর চেয়ে তো টোটো জোরে চলে, দাদা!',
  'হেঁটে গেলে আগে পৌঁছতেন, দাদা!',
  'চা খেয়ে যান দাদা, তাড়া তো নেই!',
  'আজকে পৌঁছবেন তো, দাদা?',
];
export const JOKES = { hurt: 12, losing: 17 };
export const moodOf = (i) => (i < JOKES.hurt ? 'cheer' : i < JOKES.losing ? 'hurt' : 'losing');
