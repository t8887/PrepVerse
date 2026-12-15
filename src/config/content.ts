/** Where the notes come from and which files are indexed (SPEC §3.2). */
export const CONTENT = {
  owner: 't8887',
  repo: 'interview-practice',
  branch: 'master',
  include: [/^\d{2}-[^/]+\/.+\.md$/i, /^_meta\/.+\.md$/i, /^(README|TRACKING|the-keel)\.md$/i],
  exclude: [/^\.claude\//, /^CLAUDE\.md$/i, /(^|\/)node_modules\//],
  privateFolders: [
    '06-SQL-MySQL-MongoDB',
    '12-Company',
    '16-DSA-Practice',
    '21-Mock-Interviews',
    '22-Revision',
  ],
  meta: [/^_meta\//, /^(README|TRACKING|the-keel)\.md$/i],
  domainLabels: {
    '03-NodeJS': 'Node.js',
    '06-SQL-MySQL-MongoDB': 'Databases',
    '10-Interview-Prep': 'Behavioral & Managerial',
    '11-AI-Risk-Assistant-Project': 'AI Risk Project',
    '12-Company': 'Company Prep',
    '15-AWS-Services': 'AWS',
    '18-LLD-Machine-Coding': 'LLD & Machine Coding',
    '20-Redis-OpenSearch': 'Redis & OpenSearch',
  },
} as const;
