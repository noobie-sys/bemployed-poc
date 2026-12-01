export type QuestionCategory =
  | 'personal_information'
  | 'experience'
  | 'technical_experience'
  | 'education'
  | 'work_authorization'
  | 'sponsorship'
  | 'location'
  | 'salary'
  | 'motivation'
  | 'cover_letter'
  | 'demographic'
  | 'legal'
  | 'notice_period'
  | 'referral_source'
  | 'language'
  | 'boolean_yes_no'
  | 'os_preference'
  | 'unknown';

const RULES: [QuestionCategory, RegExp][] = [
  // ── Demographic (highest priority — never auto-answer) ──────────────────────
  [
    'demographic',
    /\b(gender|race|ethnicity|veteran|disability|disabled|pronouns?|demographic|hispanic|latino|sexual orientation)\b/i,
  ],
  // ── Visa / sponsorship ──────────────────────────────────────────────────────
  [
    'sponsorship',
    /sponsor|visa|h\s*-?\s*1\s*-?\s*b|immigration|employment authorization document|\bead\b/i,
  ],
  // ── Work authorisation ──────────────────────────────────────────────────────
  [
    'work_authorization',
    /authori[sz]ed to work|work authori[sz]ation|legally (authorized|eligible)|eligible to work|work permit|permit to work|legal right to work/i,
  ],
  // ── Salary ─────────────────────────────────────────────────────────────────
  [
    'salary',
    /salary|compensation|pay range|desired (pay|salary)|expected (pay|salary|compensation)|hourly rate|salary expectation|gross.{0,20}month/i,
  ],
  // ── Legal / consent ────────────────────────────────────────────────────────
  [
    'legal',
    /\b(18|eighteen)\b.{0,20}years|age of|criminal|felony|convict|background check|non-?\s?compete|agree|consent|acknowledge|terms of|privacy|gdpr|ccpa|policy/i,
  ],
  // ── Notice period ─────────────────────────────────────────────────────────
  [
    'notice_period',
    /notice period|notice\s*time|how (soon|quickly) (can|could) you (start|join|begin)|start date|available (to start|from)|when (can|could) you start/i,
  ],
  // ── Referral / source ─────────────────────────────────────────────────────
  [
    'referral_source',
    /how did you (hear|find|learn|discover)|where did you (hear|find|learn|see)|source (of|for) (this|the) (job|opening|position|role)|referral|how do you know about/i,
  ],
  // ── Language proficiency ──────────────────────────────────────────────────
  [
    'language',
    /\b(english|russian|spanish|french|german|mandarin|chinese|japanese|korean|portuguese|arabic|hindi)\b.{0,30}(level|proficien|fluent|speak|language|b1|b2|c1|c2|a1|a2|native)|speak (fluently|natively|conversational)/i,
  ],
  // ── OS preference ─────────────────────────────────────────────────────────
  ['os_preference', /operating system|which os|primary os|which platform|mac\s*os|windows|linux/i],
  // ── Generic boolean (yes/no) experience questions ─────────────────────────
  [
    'boolean_yes_no',
    /^(do you|have you|are you|can you|did you).{0,120}(experience|background|skill|worked|built|shipped|developed|profess|knowledge|familiar|expertise)/i,
  ],
  // ── Education ─────────────────────────────────────────────────────────────
  ['education', /education|degree|university|college|graduation|\bgpa\b|school|major|diploma/i],
  // ── Technical experience ──────────────────────────────────────────────────
  [
    'technical_experience',
    /experience (with|in|using)|years?.{0,30}(with|in|using)|proficien|familiar with|worked with|hands-on|which.{0,40}(technolog|framework|tool|stack|library)/i,
  ],
  // ── Years of experience ───────────────────────────────────────────────────
  ['experience', /years? of experience|how many years|work experience|professional experience/i],
  // ── Motivation / cover letter ─────────────────────────────────────────────
  [
    'motivation',
    /why (do you want|are you interested|why this|join|apply|us)|interest you|excited|attracts you|passionate|what drew you/i,
  ],
  [
    'cover_letter',
    /cover letter|anything else|additional (information|info)|tell us (more|about yourself)|about yourself|what.{0,60}(complex|challenging|difficult).{0,60}(built|worked|developed|owned)|provide examples|portfolio.*examples|examples.*portfolio|links?.{0,20}(demo|video|screenshot|application)|complex (ui|interface|desktop|application)/i,
  ],
  // ── Location / remote ─────────────────────────────────────────────────────
  [
    'location',
    /relocat|commute|willing to move|where (do you live|are you (based|located))|time\s?zone|onsite|on-site|hybrid|based in the us|based in us|are you in the us|us.{0,10}based|applying for\b/i,
  ],
  // ── Personal info ─────────────────────────────────────────────────────────
  [
    'personal_information',
    /\b(name|email|phone|address|city|state|zip|postal|country|nationality|date of birth|birth)\b/i,
  ],
];

export function classifyQuestion(label: string): QuestionCategory {
  for (const [category, re] of RULES) {
    if (re.test(label)) return category;
  }
  return 'unknown';
}
