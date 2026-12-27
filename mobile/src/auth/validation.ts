export function maskedEmail(email?: string) {
  const [name, domain] = email?.split("@") ?? [];
  if (!name || !domain) return "your email address";
  return (
    name[0] +
    "***@" +
    domain[0] +
    "***" +
    (domain.includes(".") ? domain.slice(domain.lastIndexOf(".")) : "")
  );
}
export function validate(
  mode: string,
  fields: {
    email: string;
    password: string;
    confirm: string;
    username: string;
    fullName: string;
    token: string;
  },
) {
  const { email, password, confirm, username, fullName, token } = fields;
  if (
    ["login", "signup", "forgot"].includes(mode) &&
    (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim()) ||
      email.trim().length > 254)
  )
    return "Enter a valid email address.";
  if (mode === "login" && !password) return "Enter your password.";
  if (mode === "signup") {
    if (!fullName.trim() || fullName.trim().length > 120)
      return "Enter your full name (up to 120 characters).";
    if (!/^[a-zA-Z0-9_]{3,30}$/.test(username.trim()))
      return "Username must be 3–30 letters, numbers or underscores.";
  }
  if ((mode === "reset" || (mode === "verify" && token)) && !validToken(token))
    return "Open a valid link from your inbox.";
  if (mode === "signup" || mode === "reset") {
    const p = password.trim();
    if (
      [...p].length < 8 ||
      !/[A-Z]/.test(p) ||
      !/[a-z]/.test(p) ||
      !/[\p{Decimal_Number}]/u.test(p) ||
      !/[^\p{Letter}\p{Number}_\s]/u.test(p)
    )
      return "Use at least 8 characters with uppercase, lowercase, a number and a special character.";
    if (password !== confirm) return "Passwords do not match.";
  }
  return "";
}
export function validToken(value: string) {
  return /^[a-zA-Z0-9._~-]{1,1024}$/.test(value);
}
