/* One place for what counts as a good enough password. */
const COMMON = new Set(
  (
    "password passw0rd p@ssword p@ssw0rd password1 password12 password123 password1234 pass1234 pass@123 12345678 123456789 1234567890 0123456789 87654321 987654321 11111111 00000000 88888888 99999999 " +
    "11223344 12341234 123123123 12121212 qwertyui qwertyuiop qwerty12 qwerty123 qwerty1234 asdfghjk asdfghjkl zxcvbnm1 1q2w3e4r 1qaz2wsx abcd1234 abc12345 abcdefgh abcdefghi aaaaaaaa iloveyou sunshine princess football baseball " +
    "superman welcome1 welcome123 welcome@123 letmein1 admin123 admin1234 admin@123 administrator changeme india123 india@123 bharat123 tamilnadu chennai123 coimbatore krishna123 ganesh123 murugan123 influencer influencer123 instagram instagram123 testtest test1234 test@123"
  ).split(" "),
);

/** Returns what is wrong with a password in plain words, or an empty text when it is fine. */
export function passwordProblem(password: string, who: { office?: boolean; name?: string; email?: string } = {}) {
  const min = who.office ? 12 : 8,
    plain = password.toLowerCase();
  if (password.length < min) return `Use at least ${min} characters for the password.`;
  if (new Set(plain).size < 4) return "This password repeats the same few characters. Choose another one.";
  if (COMMON.has(plain) || COMMON.has(plain.replace(/[^a-z0-9]+$/, "")))
    return "This password is on the list of common passwords, so it is easy to guess. Choose another one.";
  const own = [who.email?.split("@")[0], ...(who.name ?? "").split(/\s+/)]
    .filter((x): x is string => !!x && x.length >= 4)
    .map((x) => x.toLowerCase());
  if (own.some((x) => plain.replace(/[^a-z]/g, "") === x.replace(/[^a-z]/g, "") || plain === x))
    return "Do not use your own name or email as the password.";
  return "";
}
