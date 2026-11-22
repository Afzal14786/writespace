import { createHash } from "node:crypto";

import type {
  ContentBlock,
  ContentDocument,
  ContentInlineNode,
  InlineMark,
  PostContentBlock,
} from "@db/schema/content-document";
import { calculateArticleReadTime } from "@modules/articles/domain/article-content";

const UUID_NAMESPACE = Buffer.from("9c7a6e2f6e8b4c0b8f6e2a4d9c1b7a30", "hex");

export const DEMO_PASSWORD = "WritespaceDemo2026!";

export const BCRYPT_SALT_ROUNDS = 12;

export function seedUuid(key: string): string {
  const digest = createHash("sha1").update(UUID_NAMESPACE).update(key).digest();
  const bytes = Buffer.from(digest.subarray(0, 16));

  bytes[6] = (bytes[6] & 0x0f) | 0x50;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;

  const hex = bytes.toString("hex");

  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20, 32),
  ].join("-");
}

export function seedSha256(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}

export interface DemoUser {
  id: string;
  fullname: string;
  username: string;
  email: string;
  bio: string;
  headline: string;
  location: string;
  profileImageUrl: string;
  bannerImageUrl: string;
  timezone: string;
  googleAuth: boolean;
  githubAuth: boolean;
  website: string;
  github: string | null;
  linkedin: string | null;
  twitter: string | null;
  youtube: string | null;
  leetcode: string | null;
  codeforces: string | null;
  createdAt: Date;
}

const profiles = [
  {
    fullname: "Alex Morgan",
    username: "alexmorgan",
    bio: "Backend engineer writing about PostgreSQL internals, distributed queues, and pragmatic API architecture.",
    headline: "Staff Backend Engineer",
    location: "Mumbai, India",
    timezone: "Asia/Kolkata",
    googleAuth: true,
    githubAuth: true,
  },
  {
    fullname: "Maya Chen",
    username: "mayachen",
    bio: "Software architect focused on TypeScript type systems, modular monoliths, and developer ergonomics.",
    headline: "Principal Software Engineer",
    location: "Singapore",
    timezone: "Asia/Singapore",
    googleAuth: true,
    githubAuth: false,
  },
  {
    fullname: "Nina Patel",
    username: "ninapatel",
    bio: "Obsessed with query plans, index design, and making slow SQL queries run in single-digit milliseconds.",
    headline: "Database Performance Engineer",
    location: "Bengaluru, India",
    timezone: "Asia/Kolkata",
    googleAuth: false,
    githubAuth: true,
  },
  {
    fullname: "Sam Wilson",
    username: "samwilson",
    bio: "Building fault-tolerant background workers, outbox pipelines, and observable microservices.",
    headline: "Distributed Systems Engineer",
    location: "London, UK",
    timezone: "Europe/London",
    googleAuth: false,
    githubAuth: false,
  },
  {
    fullname: "Ethan Brooks",
    username: "ethanbrooks",
    bio: "Cloud infrastructure, Linux networking, Docker hardening, and zero-downtime deployment pipelines.",
    headline: "Platform Engineer",
    location: "New York, USA",
    timezone: "America/New_York",
    googleAuth: true,
    githubAuth: false,
  },
  {
    fullname: "Olivia Carter",
    username: "oliviacarter",
    bio: "Application security researcher writing about session management, OAuth pitfalls, and defensive TypeScript.",
    headline: "Security Engineer",
    location: "Toronto, Canada",
    timezone: "America/Toronto",
    googleAuth: false,
    githubAuth: true,
  },
  {
    fullname: "Noah Kim",
    username: "noahkim",
    bio: "Exploring Redis data structures, write-behind caching, and high-throughput ingestion pipelines.",
    headline: "Storage & Caching Engineer",
    location: "Seoul, South Korea",
    timezone: "Asia/Seoul",
    googleAuth: false,
    githubAuth: false,
  },
  {
    fullname: "Priya Shah",
    username: "priyashah",
    bio: "Full-stack engineer bridging clean REST contracts with fast, accessible React reading experiences.",
    headline: "Senior Full-Stack Engineer",
    location: "Pune, India",
    timezone: "Asia/Kolkata",
    googleAuth: true,
    githubAuth: true,
  },
  {
    fullname: "Liam Garcia",
    username: "liamgarcia",
    bio: "Writing field notes on incident response, SLOs, structured logging, and production reliability.",
    headline: "Site Reliability Engineer",
    location: "Madrid, Spain",
    timezone: "Europe/Madrid",
    googleAuth: false,
    githubAuth: false,
  },
  {
    fullname: "Zara Khan",
    username: "zarakhan",
    bio: "Testing strategies, contract verification, and keeping fast-moving engineering teams shipping safely.",
    headline: "Staff Quality Engineer",
    location: "Hyderabad, India",
    timezone: "Asia/Kolkata",
    googleAuth: false,
    githubAuth: true,
  },
  {
    fullname: "Daniel Okafor",
    username: "danielokafor",
    bio: "Designing real-time collaboration tools, WebSocket gateways, and low-latency notification engines.",
    headline: "Realtime Systems Engineer",
    location: "Lagos, Nigeria",
    timezone: "Africa/Lagos",
    googleAuth: true,
    githubAuth: false,
  },
  {
    fullname: "Hannah Lindqvist",
    username: "hannahlindqvist",
    bio: "Editorial design systems, typography on the web, and building calm writing tools for engineers.",
    headline: "Design Systems Engineer",
    location: "Stockholm, Sweden",
    timezone: "Europe/Stockholm",
    googleAuth: false,
    githubAuth: false,
  },
] as const;

const bannerImages = [
  "https://images.unsplash.com/photo-1497366754035-f200968a6e72?w=1400",
  "https://images.unsplash.com/photo-1497366811353-6870744d04b2?w=1400",
  "https://images.unsplash.com/photo-1497366216548-37526070297c?w=1400",
  "https://images.unsplash.com/photo-1519389950473-47ba0277781c?w=1400",
];

export const DEMO_USERS: DemoUser[] = profiles.map((profile, index) => ({
  ...profile,
  id: seedUuid(`user:${profile.username}`),
  email: `${profile.username}@writespace.test`,
  profileImageUrl: `https://api.dicebear.com/9.x/avataaars/svg?seed=${profile.username}`,
  bannerImageUrl: bannerImages[index % bannerImages.length],
  website: `https://example.com/profiles/${profile.username}`,
  github: `https://github.com/${profile.username}`,
  linkedin:
    index % 2 === 0 ? `https://linkedin.com/in/${profile.username}` : null,
  twitter: index % 3 === 0 ? `https://x.com/${profile.username}` : null,
  youtube: index % 4 === 0 ? `https://youtube.com/@${profile.username}` : null,
  leetcode:
    index % 2 === 0 ? `https://leetcode.com/u/${profile.username}` : null,
  codeforces:
    index % 3 === 0
      ? `https://codeforces.com/profile/${profile.username}`
      : null,
  createdAt: new Date(Date.UTC(2026, 0, index + 1)),
}));

export type ContentStatus = "published" | "scheduled" | "draft";

interface BaseContentFixture {
  id: string;
  authorId: string;
  authorIndex: number;
  itemIndex: number;
  status: ContentStatus;
  scheduledAt: Date | null;
  publishDate: Date | null;
  createdAt: Date;
  updatedAt: Date;
  viewCount: number;
  contentDocument: ContentDocument;
  tags: string[];
  mentionedUserId: string;
}

export interface PostFixture extends BaseContentFixture {
  contentType: "post";
}

export interface ArticleFixture extends BaseContentFixture {
  contentType: "article";
  title: string;
  slug: string;
  subtitle: string;
  excerpt: string;
  readTime: number;
  coverImageUrl: string;
  coverImageAltText: string;
  coverImageCredit: string;
}

export type ContentFixture = PostFixture | ArticleFixture;

interface Topic {
  slug: string;
  title: string;
  subtitle: string;
  summary: string;
  explanation: string;
  practicalExample: string;
  calloutTone: "info" | "tip" | "warning" | "danger";
  calloutText: string;
  quote: string;
  language: string;
  filename: string;
  code: string;
  resourceUrl: string;
  tags: string[];
  coverUrl: string;
  coverAlt: string;
  inlineImageUrl: string;
  inlineImageAlt: string;
  inlineImageCaption: string;
  tableHeaders: string[];
  tableRows: string[][];
}

const topics: Topic[] = [
  {
    slug: "postgresql-indexes",
    title: "Understanding PostgreSQL Indexes in Production",
    subtitle: "How B-tree and GIN indexes shape query plans under real load",
    summary:
      "A practical exploration of PostgreSQL indexing, query plans, and balancing fast reads against write amplification.",
    explanation:
      "Indexes let PostgreSQL locate matching rows without scanning an entire heap table. Every extra index adds WAL volume and maintenance overhead on writes, so index design should always follow real production queries.",
    practicalExample:
      "Pair a composite B-tree index on (status, publish_date, id) with a GIN index on text[] tags to power cursor feeds and tag filtering simultaneously.",
    calloutTone: "tip",
    calloutText:
      "Always run EXPLAIN (ANALYZE, BUFFERS) on realistic table sizes—PostgreSQL intentionally picks sequential scans on tiny tables.",
    quote:
      "Measure the query plan before adding an index; measure write latency after adding it.",
    language: "sql",
    filename: "0002_indexes.sql",
    code: "CREATE INDEX CONCURRENTLY articles_tags_gin_idx\n  ON articles USING gin (tags);\n\nEXPLAIN (ANALYZE, BUFFERS)\nSELECT id, title FROM articles WHERE tags @> ARRAY['postgresql'];",
    resourceUrl: "https://www.postgresql.org/docs/current/indexes.html",
    tags: ["postgresql", "database", "performance", "sql"],
    coverUrl:
      "https://images.unsplash.com/photo-1518770660439-4636190af475?w=1400",
    coverAlt: "Close-up of a circuit board representing structured indexing",
    inlineImageUrl:
      "https://images.unsplash.com/photo-1461749280684-dccba630e2f6?w=1200",
    inlineImageAlt: "SQL query analysis on a developer monitor",
    inlineImageCaption:
      "Inspecting buffer hits and index scan costs in PostgreSQL.",
    tableHeaders: ["Index Type", "Best For", "Write Overhead"],
    tableRows: [
      ["B-Tree", "Equality, range, cursor ORDER BY", "Low–Medium"],
      ["GIN", "Array @> containment, JSONB, full-text", "High"],
      ["Partial B-Tree", "Active/unrevoked row subsets", "Very Low"],
    ],
  },
  {
    slug: "redis-caching",
    title: "Practical Redis Caching Strategies",
    subtitle: "TTL jitter, stampede protection, and safe invalidation",
    summary:
      "How to layer Redis in front of PostgreSQL without serving stale account data or triggering thundering herds.",
    explanation:
      "Caching reduces repeated database work and smooths p99 latency, but blind caching introduces subtle staleness bugs. Separating public read caches from mutable user-session state keeps invalidation predictable.",
    practicalExample:
      "Cache popular tag aggregations for 60 seconds with randomized TTL jitter so keys do not expire in lockstep.",
    calloutTone: "warning",
    calloutText:
      "Never store raw passwords, session tokens, or unvalidated authorization decisions in a shared public cache namespace.",
    quote: "A cache is a latency optimization, never the system of record.",
    language: "typescript",
    filename: "src/shared/cache/tags.cache.ts",
    code: "const ttlSeconds = 60 + Math.floor(Math.random() * 15);\nawait redis.set('tags:popular:v1', JSON.stringify(tags), 'EX', ttlSeconds);",
    resourceUrl: "https://redis.io/docs/latest/",
    tags: ["redis", "caching", "backend", "performance"],
    coverUrl:
      "https://images.unsplash.com/photo-1558494949-ef010cbdcc31?w=1400",
    coverAlt: "Data center racks running in-memory caches",
    inlineImageUrl:
      "https://images.unsplash.com/photo-1555066931-4365d14bab8c?w=1200",
    inlineImageAlt: "TypeScript caching utility code",
    inlineImageCaption:
      "Adding jitter prevents synchronized cache expiration spikes.",
    tableHeaders: ["Pattern", "Consistency", "Complexity"],
    tableRows: [
      ["Cache-Aside + TTL", "Eventual", "Low"],
      ["Write-Through", "Strong for cached keys", "Medium"],
      ["Event-Driven Invalidation", "Near real-time", "High"],
    ],
  },
  {
    slug: "modular-backend",
    title: "Designing Modular Backend Applications",
    subtitle:
      "Keeping controllers thin, services transactional, and domains pure",
    summary:
      "A blueprint for structuring Express + TypeScript backends around vertical feature modules and shared content identity.",
    explanation:
      "Feature-sliced modules keep controllers focused on HTTP framing while command/query services enforce authorization, transactions, and domain invariants without circular dependencies.",
    practicalExample:
      "Both Posts and Articles share a single content_items UUID so reactions, comments, saves, and reports work identically across content types.",
    calloutTone: "info",
    calloutText:
      "Keep domain helpers pure (no database imports) so they can be reused by DTOs, services, and seed scripts alike.",
    quote:
      "Good module boundaries make the next feature cheaper than the last one.",
    language: "typescript",
    filename: "src/modules/articles/articles.service.ts",
    code: "export class ArticlesService {\n  createArticle(userId: string, dto: CreateArticleDto) {\n    return this.commandService.create(userId, dto);\n  }\n}",
    resourceUrl: "https://www.typescriptlang.org/docs/",
    tags: ["architecture", "typescript", "backend", "nodejs"],
    coverUrl:
      "https://images.unsplash.com/photo-1519389950473-47ba0277781c?w=1400",
    coverAlt: "Engineers reviewing system architecture diagrams",
    inlineImageUrl:
      "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=1200",
    inlineImageAlt: "Structured developer workspace",
    inlineImageCaption:
      "Command/query separation keeps large modules readable.",
    tableHeaders: ["Layer", "Responsibility", "DB Access"],
    tableRows: [
      ["Controller", "Parse HTTP req/res", "Never"],
      ["Domain", "Pure AST & business rules", "Never"],
      ["Service / Repo", "Transactions & SQL queries", "Yes"],
    ],
  },
  {
    slug: "transactional-outbox",
    title: "Building Reliable Outbox Workers with BullMQ",
    subtitle: "At-least-once delivery, idempotency keys, and lease recovery",
    summary:
      "Why writing domain rows and outbox events inside the same PostgreSQL transaction eliminates lost notifications.",
    explanation:
      "Enqueuing a Redis job directly from an HTTP handler creates a dual-write race: the database can commit while Redis times out, or vice versa. Persisting an outbox row in the same SQL transaction guarantees durability.",
    practicalExample:
      "Each notification delivery carries a deterministic idempotencyKey so retries after worker crashes never send duplicate emails.",
    calloutTone: "danger",
    calloutText:
      "Never assume a BullMQ job runs exactly once. Always guard external side effects with database idempotency constraints.",
    quote: "Distributed systems fail in the gap between two commits.",
    language: "typescript",
    filename: "src/modules/outbox/dispatcher.ts",
    code: "await db.transaction(async (tx) => {\n  await tx.insert(contentReactions).values(reaction);\n  await tx.insert(outboxEvents).values({ eventName: 'reaction.added', payload });\n});",
    resourceUrl: "https://docs.bullmq.io/",
    tags: ["bullmq", "redis", "reliability", "architecture"],
    coverUrl:
      "https://images.unsplash.com/photo-1550751827-4bd374c3f58b?w=1400",
    coverAlt: "Glowing fiber network representing durable event queues",
    inlineImageUrl:
      "https://images.unsplash.com/photo-1558494949-ef010cbdcc31?w=1200",
    inlineImageAlt: "Production queue worker nodes",
    inlineImageCaption:
      "Lease-based claiming prevents duplicate dispatch across replicas.",
    tableHeaders: ["Failure Mode", "Mitigation", "Guarantee"],
    tableRows: [
      [
        "Redis down during write",
        "Transactional outbox table",
        "No lost events",
      ],
      [
        "Worker crash mid-job",
        "Expiring lease + reconciler",
        "Automatic recovery",
      ],
      ["Duplicate job delivery", "Unique idempotencyKey", "No double sends"],
    ],
  },
  {
    slug: "structured-content-ast",
    title: "Designing a Notion-Style ContentDocument AST",
    subtitle: "Why typed JSONB beats raw HTML for developer publishing",
    summary:
      "How storing versioned block trees in PostgreSQL JSONB makes XSS prevention, read-time math, and mention syncing trivial.",
    explanation:
      "Storing raw HTML couples your database to one editor and forces fragile regex sanitization. A discriminated union AST lets the backend validate URLs, enforce block allowlists per content type, and extract mentions deterministically.",
    practicalExample:
      "Short Posts allow 6 compact blocks while long-form Articles unlock headings, callouts, tables, and tracked inline images.",
    calloutTone: "tip",
    calloutText:
      "Always validate inline link protocols against an explicit http:/https: allowlist to eliminate javascript: XSS payloads at the DTO layer.",
    quote: "Treat rich text as structured data, not an opaque string.",
    language: "typescript",
    filename: "src/db/schema/content-document.ts",
    code: "export interface ContentDocument {\n  version: 1;\n  blocks: ContentBlock[];\n}",
    resourceUrl:
      "https://www.typescriptlang.org/docs/handbook/2/narrowing.html",
    tags: ["typescript", "tiptap", "architecture", "frontend"],
    coverUrl:
      "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=1400",
    coverAlt: "Minimal desk setup for technical writing",
    inlineImageUrl:
      "https://images.unsplash.com/photo-1555949963-ff9fe0c870eb?w=1200",
    inlineImageAlt: "Editor AST serialization view",
    inlineImageCaption:
      "One shared ContentDocument v1 schema powers both Posts and Articles.",
    tableHeaders: ["Format", "XSS Safety", "Mention Extraction"],
    tableRows: [
      ["Raw HTML", "Requires strict sanitizer", "Fragile regex"],
      ["Markdown", "Moderate", "Parser-dependent"],
      ["Typed JSONB AST", "Structural by default", "Exact AST walk"],
    ],
  },
  {
    slug: "session-refresh-rotation",
    title: "Session Management & Refresh Token Rotation",
    subtitle: "Detecting token reuse without breaking multi-tab web apps",
    summary:
      "How server-managed sessions, HttpOnly cookies, and single-flight client refresh mutexes protect user accounts.",
    explanation:
      "Long-lived JWTs cannot be revoked cleanly when a device is lost. Pairing short-lived in-memory access tokens with rotating hashed refresh tokens in PostgreSQL gives you instant revocation and theft detection.",
    practicalExample:
      "On the frontend, coalesce concurrent 401 responses behind one single-flight refresh promise so two tabs do not falsely trigger reuse detection.",
    calloutTone: "warning",
    calloutText:
      "Never persist access tokens in localStorage where any third-party script can exfiltrate them.",
    quote:
      "Security UX breaks when engineers forget that users open five tabs at once.",
    language: "typescript",
    filename: "src/lib/api/refresh-mutex.ts",
    code: "let inFlightRefresh: Promise<string | null> | null = null;\nexport function refreshAccessTokenOnce() {\n  return (inFlightRefresh ??= performRefresh().finally(() => {\n    inFlightRefresh = null;\n  }));\n}",
    resourceUrl: "https://cheatsheetseries.owasp.org/",
    tags: ["authentication", "security", "backend", "nextjs"],
    coverUrl:
      "https://images.unsplash.com/photo-1555949963-ff9fe0c870eb?w=1200",
    coverAlt: "Security verification workflow on screen",
    inlineImageUrl:
      "https://images.unsplash.com/photo-1550751827-4bd374c3f58b?w=1200",
    inlineImageAlt: "Encrypted session handshake concept",
    inlineImageCaption:
      "Each refresh links parentTokenId to replacedByTokenId for auditability.",
    tableHeaders: ["Token", "Storage", "Lifetime"],
    tableRows: [
      ["Access JWT", "JS Memory (Zustand)", "15 minutes"],
      ["Refresh Token", "HttpOnly Secure Cookie", "Rotating 7–30 days"],
      ["OTP Secret", "HMAC-SHA256 Digest in DB", "10 minutes"],
    ],
  },
  {
    slug: "cursor-pagination",
    title: "Cursor-Based Pagination for Live Feeds",
    subtitle: "Why Base64URL keyset cursors beat OFFSET at scale",
    summary:
      "Eliminating duplicate cards and deep-page slowdowns in social feeds using composite (publishDate, id) cursors.",
    explanation:
      "OFFSET scans and discards every preceding row and shifts whenever a new Post is published. Keyset pagination seeks straight to the index leaf using a deterministic tie-breaker.",
    practicalExample:
      "Encode { publishDate, id } as Base64URL and query WHERE (publish_date, id) < ($1, $2) ORDER BY publish_date DESC, id DESC LIMIT 21.",
    calloutTone: "info",
    calloutText:
      "Always fetch limit + 1 rows so you can compute hasMore accurately without running an expensive COUNT(*) query.",
    quote: "Stable feeds require deterministic tie-breakers.",
    language: "sql",
    filename: "feed_cursor.sql",
    code: "SELECT id, publish_date\nFROM content_items\nWHERE status = 'published'\n  AND (publish_date, id) < ($1, $2)\nORDER BY publish_date DESC, id DESC\nLIMIT 21;",
    resourceUrl: "https://www.postgresql.org/docs/current/queries-limit.html",
    tags: ["pagination", "postgresql", "api-design", "performance"],
    coverUrl:
      "https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?w=1400",
    coverAlt: "Analytical planning sheet for API pagination",
    inlineImageUrl:
      "https://images.unsplash.com/photo-1518770660439-4636190af475?w=1200",
    inlineImageAlt: "Constant-time index traversal",
    inlineImageCaption:
      "Keyset queries stay O(log N) regardless of scroll depth.",
    tableHeaders: ["Page Depth", "OFFSET Cost", "Keyset Cursor Cost"],
    tableRows: [
      ["Page 1", "Fast", "Fast"],
      ["Page 500", "Scans 10,000 rows", "Index seek (21 rows)"],
      ["New item inserted", "Duplicate items appear", "Zero duplicates"],
    ],
  },
  {
    slug: "api-reliability",
    title: "Building Predictable HTTP APIs with Zod",
    subtitle: "Strict DTO boundaries, status codes, and optimistic concurrency",
    summary:
      "Keeping client and server contracts synchronized with explicit schemas, consistent error envelopes, and version checks.",
    explanation:
      "A predictable API never surprises its frontend. Validating every payload at the route boundary and incrementing a version integer on updates prevents silent lost writes when two tabs edit the same draft.",
    practicalExample:
      "Return HTTP 409 Conflict whenever an editor submits a stale expectedVersion on PUT /api/v1/articles/:id.",
    calloutTone: "tip",
    calloutText:
      "Use separate JSON and multipart requests for profile updates when text fields contain nested objects alongside optional file uploads.",
    quote:
      "Explicit contracts turn runtime mysteries into compile-time errors.",
    language: "typescript",
    filename: "src/modules/articles/dtos/create-article.dto.ts",
    code: "const SafeHttpUrlSchema = z.string().url().refine(\n  (val) => val.startsWith('http://') || val.startsWith('https://'),\n  'URL must use http or https',\n);",
    resourceUrl: "https://developer.mozilla.org/en-US/docs/Web/HTTP",
    tags: ["api-design", "express", "typescript", "backend"],
    coverUrl:
      "https://images.unsplash.com/photo-1555066931-4365d14bab8c?w=1400",
    coverAlt: "Clean API validation code on screen",
    inlineImageUrl:
      "https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?w=1200",
    inlineImageAlt: "API design documentation notes",
    inlineImageCaption:
      "Zod schemas catch malformed AST blocks before they touch PostgreSQL.",
    tableHeaders: ["Status", "Meaning", "Frontend Action"],
    tableRows: [
      ["400", "Validation error", "Highlight invalid fields"],
      ["401", "Expired access JWT", "Trigger single-flight refresh"],
      ["409", "Version mismatch", "Prompt user to reload draft"],
    ],
  },
];

function textNode(text: string, marks?: InlineMark[]): ContentInlineNode {
  return marks && marks.length > 0
    ? { type: "text", text, marks }
    : { type: "text", text };
}

function buildPostDocument(
  topic: Topic,
  author: DemoUser,
  mentionedUserId: string,
  itemIndex: number,
): ContentDocument {
  // Strictly uses ONLY the 6 PostContentBlock types:
  // paragraph, code, blockquote, bulletList, orderedList, divider.
  const blocks: PostContentBlock[] = [
    {
      type: "paragraph",
      children: [
        textNode("Quick engineering note on "),
        textNode(topic.title, ["bold"]),
        textNode(`: ${topic.summary}`),
      ],
    },
    {
      type: "blockquote",
      children: [textNode(topic.quote, ["italic"])],
    },
    {
      type: "paragraph",
      children: [
        textNode(`${topic.explanation} Tagging `),
        { type: "mention", userId: mentionedUserId },
        textNode(" — curious how your team handles "),
        textNode(topic.tags[0], ["code"]),
        textNode(" in production."),
      ],
    },
  ];

  if (itemIndex % 2 === 0) {
    blocks.push({
      type: "bulletList",
      items: [
        {
          children: [
            textNode("Measure baseline latency before changing defaults."),
          ],
        },
        { children: [textNode(topic.practicalExample)] },
      ],
    });
  } else {
    blocks.push({
      type: "orderedList",
      items: [
        {
          children: [
            textNode("Reproduce the bottleneck on realistic row counts."),
          ],
        },
        {
          children: [
            textNode("Avoid "),
            textNode("premature micro-optimizations", ["strikethrough"]),
            textNode(" — focus on query shape first."),
          ],
        },
      ],
    });
  }

  blocks.push({ type: "divider" });

  blocks.push({
    type: "code",
    language: topic.language,
    filename: topic.filename,
    code: topic.code,
  });

  blocks.push({
    type: "paragraph",
    children: [
      textNode("Reference docs: "),
      { type: "link", text: topic.title, url: topic.resourceUrl },
      textNode(` — written by ${author.fullname}.`),
    ],
  });

  return {
    version: 1,
    blocks,
  };
}

function buildArticleDocument(
  topic: Topic,
  author: DemoUser,
  mentionedUserId: string,
  slug: string,
): ContentDocument {
  // Exercises ALL 10 ContentBlock types + all 4 InlineMarks!
  const inlinePublicId = `uploads/users/${author.id}/seed-inline-${slug}`;

  const blocks: ContentBlock[] = [
    {
      type: "paragraph",
      children: [
        textNode(`${topic.title} `, ["bold"]),
        textNode(
          `is one of those topics every backend team eventually meets in production. ${topic.summary}`,
        ),
      ],
    },
    {
      type: "heading",
      level: 2,
      children: [textNode("Why This Matters in Practice")],
    },
    {
      type: "paragraph",
      children: [
        textNode(`${topic.explanation} We used to rely on `),
        textNode("ad-hoc manual scripts", ["strikethrough"]),
        textNode(" before adopting "),
        textNode(topic.filename, ["code"]),
        textNode(" as our baseline standard."),
      ],
    },
    {
      type: "callout",
      tone: topic.calloutTone,
      children: [textNode(topic.calloutText)],
    },
    {
      type: "heading",
      level: 2,
      children: [textNode("Reference Implementation")],
    },
    {
      type: "code",
      language: topic.language,
      filename: topic.filename,
      code: topic.code,
    },
    {
      type: "image",
      url: topic.inlineImageUrl,
      publicId: inlinePublicId,
      altText: topic.inlineImageAlt,
      caption: topic.inlineImageCaption,
    },
    {
      type: "heading",
      level: 3,
      children: [textNode("Trade-Off Comparison")],
    },
    {
      type: "table",
      headers: topic.tableHeaders,
      rows: topic.tableRows,
    },
    {
      type: "blockquote",
      children: [textNode(topic.quote, ["italic"])],
    },
    {
      type: "heading",
      level: 3,
      children: [textNode("Implementation Checklist")],
    },
    {
      type: "orderedList",
      items: [
        {
          children: [
            textNode("Benchmark current behavior with realistic data."),
          ],
        },
        { children: [textNode(topic.practicalExample)] },
        {
          children: [
            textNode("Add observability before rolling out to 100% traffic."),
          ],
        },
      ],
    },
    {
      type: "bulletList",
      items: [
        {
          children: [
            textNode("Reviewed alongside "),
            { type: "mention", userId: mentionedUserId },
            textNode(" during our architecture sync."),
          ],
        },
        {
          children: [
            textNode("Official documentation: "),
            { type: "link", text: topic.title, url: topic.resourceUrl },
          ],
        },
      ],
    },
    {
      type: "divider",
    },
    {
      type: "paragraph",
      children: [
        textNode(
          `That wraps up our walkthrough. Drop a comment below if you have run into edge cases with ${topic.tags[0]} — ${author.fullname} is always happy to compare notes.`,
        ),
      ],
    },
  ];

  return {
    version: 1,
    blocks,
  };
}

export function buildContentFixtures(): ContentFixture[] {
  const itemCountPerUser = 10; // 6 Posts (4 pub, 1 sched, 1 draft) + 4 Articles (2 pub, 1 sched, 1 draft)
  const fixtures: ContentFixture[] = [];

  const hourInMs = 60 * 60 * 1000;
  const dayInMs = 24 * hourInMs;
  // Spread published items across Sep–Nov 2026 so timestamps feel fresh in the feed.
  const baseDate = Date.UTC(2026, 8, 15, 9, 0, 0);

  DEMO_USERS.forEach((author, authorIndex) => {
    for (let itemIndex = 0; itemIndex < itemCountPerUser; itemIndex += 1) {
      const topic = topics[(authorIndex * 3 + itemIndex) % topics.length];
      const mentionedUser = DEMO_USERS[(authorIndex + 5) % DEMO_USERS.length];

      const isPost = itemIndex < 6;
      const id = seedUuid(`content:${author.username}:${itemIndex + 1}`);

      const status: ContentStatus = isPost
        ? itemIndex < 4
          ? "published"
          : itemIndex === 4
            ? "scheduled"
            : "draft"
        : itemIndex < 8
          ? "published"
          : itemIndex === 8
            ? "scheduled"
            : "draft";

      const createdAt = new Date(
        baseDate + (authorIndex * 5 + itemIndex * 6) * dayInMs * 0.45,
      );

      const scheduledAt =
        status === "scheduled"
          ? new Date(
              Date.UTC(2027, 2, 1 + authorIndex, 10, 0, 0) +
                itemIndex * hourInMs,
            )
          : null;

      const publishDate =
        status === "published"
          ? new Date(createdAt.getTime() + hourInMs)
          : null;

      const updatedAt =
        publishDate ?? new Date(createdAt.getTime() + 30 * 60_000);

      const viewCount =
        status === "published"
          ? 120 + ((authorIndex * 67 + itemIndex * 41) % 1450)
          : 0;

      if (isPost) {
        const contentDocument = buildPostDocument(
          topic,
          author,
          mentionedUser.id,
          itemIndex,
        );

        fixtures.push({
          id,
          contentType: "post",
          authorId: author.id,
          authorIndex,
          itemIndex,
          status,
          scheduledAt,
          publishDate,
          createdAt,
          updatedAt,
          viewCount,
          contentDocument,
          tags: topic.tags.slice(0, 4),
          mentionedUserId: mentionedUser.id,
        });
        continue;
      }

      const slug = `${topic.slug}-${author.username}-${itemIndex + 1}`;
      const contentDocument = buildArticleDocument(
        topic,
        author,
        mentionedUser.id,
        slug,
      );

      fixtures.push({
        id,
        contentType: "article",
        authorId: author.id,
        authorIndex,
        itemIndex,
        status,
        scheduledAt,
        publishDate,
        createdAt,
        updatedAt,
        viewCount,
        contentDocument,
        tags: topic.tags.slice(0, 4),
        mentionedUserId: mentionedUser.id,
        title: `${topic.title} (${author.fullname.split(" ")[0]}'s Notes)`,
        slug,
        subtitle: topic.subtitle,
        excerpt: topic.summary.slice(0, 250),
        readTime: calculateArticleReadTime(contentDocument),
        coverImageUrl: topic.coverUrl,
        coverImageAltText: topic.coverAlt,
        coverImageCredit: "Unsplash",
      });
    }
  });

  return fixtures;
}

export const CONTENT_FIXTURES = buildContentFixtures();

export const PUBLISHED_CONTENT_FIXTURES = CONTENT_FIXTURES.filter(
  (content) => content.status === "published",
);
