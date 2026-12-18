// app/components/BlogPost.tsx
// ─────────────────────────────────────────────────────────────────────────────
// Reusable blog post layout component.
//
// Usage in any page.tsx:
//
//   import { BlogPost } from '../../components/BlogPost'
//   export default function MyBlogPage() {
//     return <BlogPost post={POST_DATA} />
//   }
//
// The `post` prop accepts a `BlogPostData` object.  All fields except `slug`,
// `title`, `excerpt`, and `children` are optional - omit sections you don't
// need and they simply won't render.
// ─────────────────────────────────────────────────────────────────────────────

import React from 'react'
import Link from 'next/link'
import Image from 'next/image'
import Navigation from './Navigation'
import Footer from './Footer'
import { SEOWrapper } from './SEOWrapper'
import { RecentArticlesSidebar, type SidebarArticle } from './RecentArticlesSidebar'
import type { ReactNode } from 'react'

// ── Types ─────────────────────────────────────────────────────────────────────

export interface BlogTag {
  label: string
  /** Tailwind colour variant: 'sky' | 'emerald' | 'violet' | 'amber' | 'rose' | 'slate' */
  color?: 'sky' | 'emerald' | 'violet' | 'amber' | 'rose' | 'slate'
}

export interface BlogAuthor {
  name: string
  title: string
  /** href for the author profile page */
  href: string
  /** /public path to avatar image */
  image: string
}

export interface BlogStatCard {
  value: string
  label: string
}

export type NumberedItemAccent = 'sky' | 'gold' | 'pink'

export interface BlogNumberedItem {
  num: string
  title: string
  /** Short stat / callout badge text */
  stat: string
  body: string
  source: string
  sourceUrl?: string | null
  accent: NumberedItemAccent
}

export interface BlogRelatedLink {
  label: string
  href: string
  desc: string
}

export interface BlogRelatedArticle {
  title: string
  href: string
  tag: string
}

export interface BlogCTA {
  badge?: string
  heading: string
  body: string
  primaryLabel: string
  primaryHref: string
  secondaryLabel?: string
  secondaryHref?: string
}

export interface BlogFAQItem {
  question: string
  answer: string
}

export interface BlogPostData {
  // ── SEO / meta ────────────────────────────────────────────────
  slug: string
  canonicalUrl: string
  /** JSON-LD datePublished (ISO string) */
  datePublished: string
  /** JSON-LD dateModified (ISO string) */
  dateModified?: string
  /** Set to 'NewsArticle' for political/news content (Google News eligible).
   *  Defaults to 'Article' for evergreen blog posts. */
  schemaType?: 'Article' | 'NewsArticle'
  /** Article section / category for JSON-LD, e.g. "News & Commentary" */
  articleSection?: string
  /** Keywords for JSON-LD (string array) */
  keywords?: string[]

  // ── Header ───────────────────────────────────────────────────
  tags: BlogTag[]
  /** Display date string, e.g. "March 27, 2026" */
  date: string
  readTime: string
  /**
   * ReactNode title. For plain-string pages, use `titleText` +
   * optional `titleAccent` instead (accent is wrapped in sky-600 span).
   */
  title?: ReactNode
  /** Plain-string title - rendered with optional `titleAccent` highlighted */
  titleText?: string
  /** Substring of `titleText` to highlight in sky-600 */
  titleAccent?: string
  /** ReactNode excerpt / lede. For plain-string pages use `excerptText`. */
  excerpt?: ReactNode
  /** Plain-string excerpt */
  excerptText?: string
  /** Omit author card if not applicable */
  author?: BlogAuthor

  // ── Hero image ───────────────────────────────────────────────
  heroImage: string
  heroImageAlt: string
  /** Small overlay caption on the hero */
  heroCaption?: string
  /**
   * Optional branded OG/social image (e.g. a Satori-minted
   * `/thumbnails/[slug].png`). Falls back to `heroImage` when omitted.
   */
  ogImage?: string

  // ── Breadcrumb ───────────────────────────────────────────────
  breadcrumb: { label: string; href?: string }[]

  // ── Body content ─────────────────────────────────────────────
  /** Arbitrary JSX rendered before the numbered list */
  children?: ReactNode
  /** HTML string rendered as intro prose (dangerouslySetInnerHTML) */
  bodyIntroHtml?: string
  /** HTML string rendered as closing prose after the numbered list */
  bodyClosingHtml?: string

  // ── Optional numbered list ────────────────────────────────────
  numberedItems?: BlogNumberedItem[]

  // ── Optional stat cards (rendered inside body) ────────────────
  statCards?: BlogStatCard[]

  // ── FAQ section (generates FAQPage schema for rich snippets) ──
  faq?: BlogFAQItem[]

  // ── Table of Contents - auto-generated from numberedItems ─────
  /** Set false to hide the auto-generated TOC. Defaults to true when numberedItems exist. */
  showTOC?: boolean

  // ── Related internal links block ─────────────────────────────
  relatedLinksHeading?: string
  relatedLinks?: BlogRelatedLink[]

  // ── Related articles grid (bottom of post) ───────────────────
  relatedArticles?: BlogRelatedArticle[]

  // ── Bottom CTA ───────────────────────────────────────────────
  cta?: BlogCTA

  // ── Sidebar overrides ────────────────────────────────────────
  sidebarArticles?: SidebarArticle[]
  showSidebarCTA?: boolean
  /**
   * Override the root breadcrumb link (default: Blog → /blog).
   * Pass e.g. `{ name: 'Service Areas', href: '/service-areas' }` for
   * non-blog pages that re-use this layout.
   */
  breadcrumbRoot?: { name: string; href: string }}

// ── Accent helpers ────────────────────────────────────────────────────────────

const TAG_COLOR_CLASSES: Record<string, string> = {
  sky:     'text-sky-700 bg-sky-50 border-sky-200',
  emerald: 'text-emerald-700 bg-emerald-50 border-emerald-200',
  violet:  'text-violet-700 bg-violet-50 border-violet-200',
  amber:   'text-amber-700 bg-amber-50 border-amber-200',
  rose:    'text-rose-700 bg-rose-50 border-rose-200',
  slate:   'text-slate-700 bg-slate-100 border-slate-200',
}

const NUMBERED_ACCENT: Record<NumberedItemAccent, { badge: string; num: string; hover: string }> = {
  sky:  { badge: 'bg-sky-50 text-sky-700 border-sky-200',            num: 'text-sky-500',    hover: 'hover:border-sky-300' },
  gold: { badge: 'bg-amber-50 text-amber-700 border-amber-200',      num: 'text-amber-500',  hover: 'hover:border-amber-300' },
  pink: { badge: 'bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200', num: 'text-fuchsia-500', hover: 'hover:border-fuchsia-300' },
}

// ── Lightweight Markdown → HTML converter (bold, italic, links, line breaks) ─
function markdownToHtml(md: string): string {
  return md
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')       // **bold**
    .replace(/\*(.+?)\*/g, '<em>$1</em>')                    // *italic*
    .replace(/\[(.+?)\]\((.+?)\)/g, '<a href="$2" style="color:#0ea5e9;font-weight:600">$1</a>') // [text](url)
    .replace(/\n\n/g, '</p><p>')                              // double newline → paragraph
    .replace(/\n/g, '<br />')                                 // single newline → line break
    .replace(/^/, '<p>').replace(/$/, '</p>')                 // wrap in <p>
}

// ── Slug helper for TOC anchors ───────────────────────────────────────────────
function slugify(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
}

// ── Sub-components ────────────────────────────────────────────────────────────

function Breadcrumb({ items, root }: { items: BlogPostData['breadcrumb']; root?: { name: string; href: string } }) {
  return (
    <div className="flex items-center gap-2 text-sm text-slate-400 mb-6">
      <Link href={root?.href ?? '/blog'} className="hover:text-sky-600 transition-colors">{root?.name ?? 'Blog'}</Link>
      {items.map((item, i) => (
        <span key={i} className="flex items-center gap-2">
          <span>/</span>
          {item.href ? (
            <Link href={item.href} className="hover:text-sky-600 transition-colors text-slate-500">
              {item.label}
            </Link>
          ) : (
            <span className="text-slate-600 font-medium">{item.label}</span>
          )}
        </span>
      ))}
    </div>
  )
}

function AuthorCard({ author }: { author: BlogAuthor }) {
  return (
    <Link
      href={author.href}
      className="inline-flex items-center gap-3 p-4 rounded-xl border border-slate-200 bg-slate-50 hover:border-sky-300 hover:bg-sky-50 transition-all group"
    >
      <div className="relative w-12 h-12 rounded-full overflow-hidden shrink-0 border border-slate-200">
        <Image src={author.image} alt={author.name} fill className="object-cover" sizes="48px" />
      </div>
      <div>
        <div className="font-bold text-slate-900 text-sm group-hover:text-sky-700 transition-colors">{author.name}</div>
        <div className="text-xs text-slate-500">{author.title}</div>
      </div>
      <svg className="w-4 h-4 text-slate-400 group-hover:text-sky-500 ml-auto transition-colors shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
      </svg>
    </Link>
  )
}

function HeroImage({ src, alt, caption }: { src: string; alt: string; caption?: string }) {
  return (
    <div className="mb-12 rounded-2xl overflow-hidden shadow-lg">
      <div className="relative w-full h-72 md:h-96">
        <Image src={src} alt={alt} fill className="object-cover" priority sizes="(max-width: 768px) 100vw, 80vw" />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/60 to-transparent" />
        {caption && (
          <div className="absolute bottom-6 left-6">
            <span className="text-white font-bold text-lg">{caption}</span>
          </div>
        )}
      </div>
    </div>
  )
}

function StatCards({ cards }: { cards: BlogStatCard[] }) {
  return (
    <div className="not-prose grid grid-cols-2 md:grid-cols-4 gap-4 my-10">
      {cards.map((s, i) => (
        <div key={i} className="text-center p-5 bg-sky-50 rounded-2xl border border-sky-100">
          <div className="text-3xl font-extrabold text-sky-700 mb-1">{s.value}</div>
          <div className="text-xs text-slate-600 leading-snug">{s.label}</div>
        </div>
      ))}
    </div>
  )
}

function NumberedList({ items }: { items: BlogNumberedItem[] }) {
  return (
    <div className="space-y-6 mb-14">
      {items.map((point, i) => {
        const ac = NUMBERED_ACCENT[point.accent]
        return (
          <div key={i} id={`section-${slugify(point.title)}`} className={`p-7 bg-white rounded-2xl border border-slate-200 ${ac.hover} hover:shadow-sm transition-all scroll-mt-32`}>
            <div className="flex items-start gap-5">
              <span className={`text-4xl font-black ${ac.num} leading-none shrink-0 select-none`}>{point.num}</span>
              <div className="flex-1 min-w-0">
                <h3 className="text-xl font-bold text-slate-900 mb-2">{point.title}</h3>
                <span className={`inline-block text-xs font-bold px-3 py-1 rounded-full border mb-4 ${ac.badge}`}>
                  {point.stat}
                </span>
            <div
              className="mt-3 text-slate-700 leading-relaxed prose prose-sm max-w-none"
              dangerouslySetInnerHTML={{ __html: markdownToHtml(point.body) }}
            />
                {point.sourceUrl ? (
                  <a
                    href={point.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-3 inline-flex items-center gap-1 text-xs text-slate-400 hover:text-sky-600 transition-colors"
                  >
                    <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                    </svg>
                    Source: {point.source}
                  </a>
                ) : (
                  <span className="mt-3 inline-block text-xs text-slate-400">Source: {point.source}</span>
                )}
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )
}

function RelatedLinksBlock({ heading, links }: { heading: string; links: BlogRelatedLink[] }) {
  return (
    <div className="not-prose my-10 p-7 bg-slate-50 rounded-2xl border border-slate-200">
      <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-5">{heading}</p>
      <div className="grid sm:grid-cols-2 gap-3">
        {links.map((item, i) => (
          <Link
            key={i}
            href={item.href}
            className="flex flex-col p-4 bg-white rounded-xl border border-slate-200 hover:border-sky-400 hover:shadow-sm transition-all group"
          >
            <span className="font-semibold text-slate-900 group-hover:text-sky-700 transition-colors text-sm">{item.label}</span>
            <span className="text-xs text-slate-500 mt-1 leading-snug">{item.desc}</span>
          </Link>
        ))}
      </div>
    </div>
  )
}

function RelatedArticlesGrid({ articles }: { articles: BlogRelatedArticle[] }) {
  return (
    <div className="mt-14 pt-10 border-t border-slate-100">
      <h3 className="text-xl font-bold text-slate-900 mb-6">Related Articles</h3>
      <div className="grid sm:grid-cols-2 gap-4">
        {articles.map((post, i) => (
          <Link
            key={i}
            href={post.href}
            className="flex flex-col p-5 bg-slate-50 hover:bg-sky-50 rounded-xl border border-slate-200 hover:border-sky-200 transition-all group"
          >
            <span className="text-xs font-bold text-sky-600 mb-2">{post.tag}</span>
            <span className="font-semibold text-slate-800 group-hover:text-sky-700 transition-colors text-sm leading-snug">
              {post.title}
            </span>
          </Link>
        ))}
      </div>
    </div>
  )
}

function CTABlock({ cta }: { cta: BlogCTA }) {
  return (
    <div className="mt-14 p-8 bg-slate-950 rounded-2xl text-white text-center">
      {cta.badge && (
        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-sky-500/50 bg-sky-500/10 mb-6">
          <div className="w-2 h-2 rounded-full bg-sky-500 animate-pulse" />
          <span className="text-xs font-bold text-sky-500 uppercase tracking-widest">{cta.badge}</span>
        </div>
      )}
      <h2 className="text-2xl font-bold mb-3">{cta.heading}</h2>
      <p className="text-slate-400 mb-8 max-w-xl mx-auto leading-relaxed">{cta.body}</p>
      <div className="flex flex-col sm:flex-row gap-4 justify-center">
        <Link
          href={cta.primaryHref}
          className="px-8 py-3.5 bg-sky-500 hover:bg-sky-600 text-white font-bold rounded-lg transition-all shadow-lg shadow-sky-500/20"
        >
          {cta.primaryLabel}
        </Link>
        {cta.secondaryLabel && cta.secondaryHref && (
          <Link
            href={cta.secondaryHref}
            className="px-8 py-3.5 bg-white/10 border border-white/20 hover:bg-white/20 text-white font-bold rounded-lg transition-all"
          >
            {cta.secondaryLabel}
          </Link>
        )}
      </div>
    </div>
  )
}

function AuthorFooter({ author }: { author: BlogAuthor }) {
  return (
    <div className="mt-12 pt-8 border-t border-slate-100 flex items-start gap-5">
      <Link
        href={author.href}
        className="relative w-16 h-16 rounded-full overflow-hidden shrink-0 border-2 border-slate-200 hover:border-sky-400 transition-colors"
      >
        <Image src={author.image} alt={author.name} fill className="object-cover" sizes="64px" />
      </Link>
      <div>
        <Link href={author.href} className="font-bold text-slate-900 hover:text-sky-600 transition-colors">
          {author.name}
        </Link>
        <p className="text-sm text-slate-500 mt-0.5">{author.title}</p>
      </div>
    </div>
  )
}

// ── JSON-LD builder ───────────────────────────────────────────────────────────

function ArticleJsonLd({ post }: { post: BlogPostData }) {
  const titleString = post.titleText ?? (typeof post.title === 'string' ? post.title : '')
  const schemaType = post.schemaType ?? 'Article'
  const schema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': schemaType,
    headline: titleString,
    datePublished: post.datePublished,
    dateModified: post.dateModified ?? post.datePublished,
    ...(post.author ? {
      author: {
        '@type': 'Person',
        name: post.author.name,
        url: `https://www.austin-web-services.com${post.author.href}`,
      },
    } : {}),
    publisher: {
      '@type': 'Organization',
      name: 'Austin Web Services',
      url: 'https://www.austin-web-services.com',
      logo: {
        '@type': 'ImageObject',
        url: 'https://www.austin-web-services.com/austin%20web%20services.png',
      },
    },
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': post.canonicalUrl,
    },
    image: `https://www.austin-web-services.com${post.ogImage ?? post.heroImage}`,
    isAccessibleForFree: true,
    ...(post.articleSection ? { articleSection: post.articleSection } : {}),
    ...(post.keywords && post.keywords.length > 0 ? { keywords: post.keywords.join(', ') } : {}),
    description: post.excerptText ?? '',
  }
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
    />
  )
}

function BreadcrumbJsonLd({ items, slug, root }: { items: BlogPostData['breadcrumb']; slug: string; root?: { name: string; href: string } }) {
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://www.austin-web-services.com' },
      { '@type': 'ListItem', position: 2, name: root?.name ?? 'Blog', item: `https://www.austin-web-services.com${root?.href ?? '/blog'}` },
      ...items.map((item, i) => ({
        '@type': 'ListItem',
        position: i + 3,
        name: item.label,
        item: `https://www.austin-web-services.com${item.href ?? slug}`,
      })),
    ],
  }
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
    />
  )
}

function FAQJsonLd({ faq }: { faq: BlogFAQItem[] }) {
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faq.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.answer,
      },
    })),
  }
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
    />
  )
}

function TableOfContents({ items }: { items: BlogNumberedItem[] }) {
  return (
    <nav className="not-prose my-8 p-6 bg-slate-50 rounded-2xl border border-slate-200" aria-label="Table of Contents">
      <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-4">In This Article</p>
      <ol className="space-y-2">
        {items.map((item, i) => (
          <li key={i}>
            <a
              href={`#section-${slugify(item.title)}`}
              className="flex items-start gap-3 text-sm text-slate-700 hover:text-sky-600 transition-colors group"
            >
              <span className="font-bold text-slate-400 group-hover:text-sky-500 shrink-0">{item.num}.</span>
              <span className="leading-snug">{item.title}</span>
            </a>
          </li>
        ))}
      </ol>
    </nav>
  )
}

function FAQSection({ faq }: { faq: BlogFAQItem[] }) {
  return (
    <div className="my-12">
      <h2 className="text-2xl font-bold text-slate-900 mb-6">Frequently Asked Questions</h2>
      <div className="space-y-4">
        {faq.map((item, i) => (
          <details key={i} className="group p-5 bg-slate-50 rounded-xl border border-slate-200 hover:border-sky-200 transition-colors">
            <summary className="font-semibold text-slate-900 cursor-pointer list-none flex items-center justify-between gap-4">
              <span>{item.question}</span>
              <svg className="w-5 h-5 text-slate-400 group-open:rotate-180 transition-transform shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </summary>
            <div
              className="mt-3 text-slate-700 leading-[1.8] prose prose-sm max-w-none"
              dangerouslySetInnerHTML={{ __html: item.answer }}
            />
          </details>
        ))}
      </div>
    </div>
  )
}

// ── Shared prose class string ─────────────────────────────────────────────────
// Single source of truth for all blog article body typography.
const PROSE_CLS = [
  // Base
  'prose prose-lg max-w-none break-words',
  // ── Headings ──
  'prose-headings:font-extrabold prose-headings:tracking-tight prose-headings:text-slate-900',
  // h2: large section divider with sky left-border accent
  'prose-h2:text-[1.875rem] prose-h2:leading-tight prose-h2:mt-16 prose-h2:mb-5',
  'prose-h2:pl-4 prose-h2:border-l-4 prose-h2:border-sky-500',
  // h3: clear sub-section, no border
  'prose-h3:text-2xl prose-h3:leading-snug prose-h3:mt-10 prose-h3:mb-3 prose-h3:text-slate-800',
  // h4/h5
  'prose-h4:text-xl prose-h4:leading-snug prose-h4:mt-8 prose-h4:mb-3',
  'prose-h5:text-lg prose-h5:font-bold prose-h5:mt-6 prose-h5:mb-2',
  // ── Paragraphs ──
  'prose-p:text-slate-700 prose-p:leading-[1.85] prose-p:mt-0 prose-p:mb-6',
  // ── Lists - generous spacing, sky bullet markers ──
  'prose-ul:my-6 prose-ol:my-6',
  'prose-li:text-slate-700 prose-li:leading-[1.8] prose-li:mb-2',
  'prose-li:marker:text-sky-500 prose-li:marker:font-bold',
  'prose-ul:pl-5 prose-ol:pl-5',
  // ── Inline ──
  'prose-strong:text-slate-900 prose-strong:font-bold',
  'prose-em:text-slate-800 prose-em:not-italic prose-em:font-medium',
  'prose-a:text-sky-600 prose-a:font-semibold prose-a:no-underline hover:prose-a:underline hover:prose-a:text-sky-700',
  // ── Code ──
  'prose-code:text-sky-700 prose-code:bg-sky-50 prose-code:px-1.5 prose-code:py-0.5 prose-code:rounded prose-code:font-mono prose-code:text-sm prose-code:before:content-none prose-code:after:content-none',
  'prose-pre:bg-slate-950 prose-pre:text-slate-200 prose-pre:rounded-xl prose-pre:overflow-x-auto',
  // ── Tables ──
  'prose-table:text-sm prose-th:text-slate-900 prose-th:font-bold prose-th:bg-slate-50 prose-td:text-slate-700 prose-td:align-top',
  // ── Blockquote ──
  'prose-blockquote:border-l-4 prose-blockquote:border-sky-400 prose-blockquote:bg-sky-50 prose-blockquote:rounded-r-xl prose-blockquote:py-1 prose-blockquote:px-6 prose-blockquote:not-italic prose-blockquote:text-slate-700',
  'prose-ol:text-slate-700 prose-ul:text-slate-700',
  'prose-img:max-w-full prose-img:h-auto',
].join(' ')

// ── Reusable body components (importable in page.tsx children) ────────────────

/** Sky callout box - use for key insights, tips, or warnings */
export function Callout({ icon = '💡', label = 'Key Insight', children }: { icon?: string; label?: string; children: React.ReactNode }) {
  return (
    <div className="not-prose my-8 flex gap-4 p-5 bg-sky-50 border border-sky-200 rounded-2xl">
      <span className="text-2xl shrink-0 mt-0.5">{icon}</span>
      <div>
        <p className="text-xs font-bold text-sky-600 uppercase tracking-widest mb-1">{label}</p>
        <div className="text-slate-700 leading-relaxed text-[0.95rem]">{children}</div>
      </div>
    </div>
  )
}

/** Amber warning / caution box */
export function Warning({ children }: { children: React.ReactNode }) {
  return (
    <div className="not-prose my-8 flex gap-4 p-5 bg-amber-50 border border-amber-200 rounded-2xl">
      <span className="text-2xl shrink-0 mt-0.5">⚠️</span>
      <div>
        <p className="text-xs font-bold text-amber-600 uppercase tracking-widest mb-1">Watch Out</p>
        <div className="text-slate-700 leading-relaxed text-[0.95rem]">{children}</div>
      </div>
    </div>
  )
}

/** InfoRow - subtle metadata line under an h2/h3, e.g. "18 holes · Moderate · East Austin" */
export function InfoRow({ children }: { children: React.ReactNode }) {
  return (
    <div className="not-prose flex flex-wrap items-center gap-2 mb-5 -mt-3">
      {React.Children.toArray(children instanceof Array ? children : [children])
        .flatMap((child, i, arr) =>
          i < arr.length - 1
            ? [<span key={`c-${i}`} className="text-sm font-semibold text-slate-600">{child}</span>, <span key={`d-${i}`} className="text-slate-300 select-none">·</span>]
            : [<span key={`c-${i}`} className="text-sm font-semibold text-slate-600">{child}</span>]
        )}
    </div>
  )
}

/** Section divider with label - visually separates major content blocks */
export function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="not-prose flex items-center gap-3 my-10">
      <div className="h-px flex-1 bg-slate-200" />
      <span className="text-xs font-bold text-slate-400 uppercase tracking-widest px-3">{children}</span>
      <div className="h-px flex-1 bg-slate-200" />
    </div>
  )
}

/** Quick-stats row - 2-4 numbers that anchor a section */
export function QuickStats({ stats }: { stats: { value: string; label: string }[] }) {
  return (
    <div className={`not-prose grid grid-cols-${Math.min(stats.length, 4)} gap-4 my-8`}>
      {stats.map((s, i) => (
        <div key={i} className="text-center p-5 bg-slate-50 rounded-2xl border border-slate-200">
          <div className="text-2xl font-extrabold text-sky-600 mb-1">{s.value}</div>
          <div className="text-xs text-slate-500 leading-snug">{s.label}</div>
        </div>
      ))}
    </div>
  )
}

/** Two-column comparison table */
export function CompareTable({ left, right, rows }: {
  left: string
  right: string
  rows: { label: string; a: string; b: string }[]
}) {
  return (
    <div className="not-prose my-8 overflow-x-auto rounded-2xl border border-slate-200">
      <table className="w-full text-sm">
        <thead>
          <tr className="bg-slate-900 text-white">
            <th className="px-4 py-3 text-left font-bold text-slate-400 w-1/3">Feature</th>
            <th className="px-4 py-3 text-left font-bold">{left}</th>
            <th className="px-4 py-3 text-left font-bold">{right}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className={i % 2 === 0 ? 'bg-white' : 'bg-slate-50'}>
              <td className="px-4 py-3 font-semibold text-slate-600">{r.label}</td>
              <td className="px-4 py-3 text-slate-700">{r.a}</td>
              <td className="px-4 py-3 text-slate-700">{r.b}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** Numbered step list - cleaner than prose ol for how-to sections */
export function StepList({ steps }: { steps: { title: string; body: string }[] }) {
  return (
    <div className="not-prose my-8 space-y-4">
      {steps.map((s, i) => (
        <div key={i} className="flex gap-4 p-5 bg-white border border-slate-200 rounded-xl hover:border-sky-300 transition-colors">
          <div className="w-9 h-9 rounded-full bg-sky-500 text-white font-extrabold text-sm flex items-center justify-center shrink-0">{i + 1}</div>
          <div>
            <p className="font-bold text-slate-900 mb-1">{s.title}</p>
            <p className="text-slate-600 text-sm leading-relaxed">{s.body}</p>
          </div>
        </div>
      ))}
    </div>
  )
}

// ── Main export ───────────────────────────────────────────────────────────────

export function BlogPost({ post }: { post: BlogPostData }) {
  const showTOC = post.showTOC !== false && post.numberedItems && post.numberedItems.length > 0
  return (
    <SEOWrapper slug={post.slug}>
      <ArticleJsonLd post={post} />
      <BreadcrumbJsonLd items={post.breadcrumb} slug={post.slug} root={post.breadcrumbRoot} />
      {post.faq && post.faq.length > 0 && <FAQJsonLd faq={post.faq} />}

      <div className="min-h-screen bg-white">
        <Navigation />

        <div className="pt-28 pb-24 bg-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6">

            {/* ── TWO-COLUMN LAYOUT ─────────────────────────────── */}
            <div className="flex flex-col lg:flex-row gap-14 items-start">

              {/* ── MAIN ARTICLE COLUMN ─────────────────────────── */}
              <article className="w-full flex-1 min-w-0">
                <div className="max-w-3xl mx-auto px-0">

                  <Breadcrumb items={post.breadcrumb} root={post.breadcrumbRoot} />

                  {/* Header */}
                  <div className="mb-10">
                    <div className="flex items-center gap-3 mb-6 flex-wrap">
                      {post.tags.map((tag, i) => (
                        <span
                          key={i}
                          className={`text-sm font-bold px-4 py-2 rounded-full border ${TAG_COLOR_CLASSES[tag.color ?? 'slate']}`}
                        >
                          {tag.label}
                        </span>
                      ))}
                      <span className="text-sm text-slate-500">
                        <time dateTime={post.datePublished}>{post.date}</time>
                      </span>
                      <span className="text-sm text-slate-500">{post.readTime}</span>
                    </div>

                    <h1 className="text-3xl sm:text-4xl md:text-5xl font-bold text-slate-900 mb-6 leading-tight tracking-tight break-words">
                      {post.title ?? (
                        post.titleText && post.titleAccent && post.titleText.includes(post.titleAccent)
                          ? (() => {
                              const idx = post.titleText.indexOf(post.titleAccent)
                              return (
                                <>
                                  {post.titleText.slice(0, idx)}
                                  <span className="text-sky-600">{post.titleAccent}</span>
                                  {post.titleText.slice(idx + post.titleAccent.length)}
                                </>
                              )
                            })()
                          : post.titleText
                      )}
                    </h1>
                    <div className="text-xl text-slate-700 leading-relaxed mb-8 font-normal">
                      {post.excerpt ?? post.excerptText}
                    </div>

                    {post.author && <AuthorCard author={post.author} />}
                  </div>

                  <HeroImage
                    src={post.heroImage}
                    alt={post.heroImageAlt}
                    caption={post.heroCaption}
                  />

                  {/* ── BODY CONTENT ──────────────────────────────── */}
                  {/* Stat cards (if declared before children) */}
                  {post.statCards && <StatCards cards={post.statCards} />}

                  {/* Intro HTML prose */}
                  {post.bodyIntroHtml && (
                    <div
                      className={PROSE_CLS}
                      dangerouslySetInnerHTML={{ __html: post.bodyIntroHtml }}
                    />
                  )}

                  {/* Table of Contents */}
                  {showTOC && <TableOfContents items={post.numberedItems!} />}

                  {/* Main prose / custom JSX */}
                  {post.children && (
                    <div className={PROSE_CLS}>
                      {post.children}
                    </div>
                  )}

                  {/* Numbered list */}
                  {post.numberedItems && post.numberedItems.length > 0 && (
                    <NumberedList items={post.numberedItems} />
                  )}

                  {/* FAQ section (with FAQPage schema for rich snippets) */}
                  {post.faq && post.faq.length > 0 && <FAQSection faq={post.faq} />}

                  {/* Closing HTML prose */}
                  {post.bodyClosingHtml && (
                    <div
                      className={PROSE_CLS}
                      dangerouslySetInnerHTML={{ __html: post.bodyClosingHtml }}
                    />
                  )}

                  {/* Related internal links */}
                  {post.relatedLinks && post.relatedLinks.length > 0 && (
                    <RelatedLinksBlock
                      heading={post.relatedLinksHeading ?? 'Related Services'}
                      links={post.relatedLinks}
                    />
                  )}

                  {/* Related articles */}
                  {post.relatedArticles && post.relatedArticles.length > 0 && (
                    <RelatedArticlesGrid articles={post.relatedArticles} />
                  )}

                  {/* CTA */}
                  {post.cta && <CTABlock cta={post.cta} />}

                  {/* Author bio footer */}
                  {post.author && <AuthorFooter author={post.author} />}

                  <div className="mt-10 pt-6 border-t border-slate-100">
                    <Link href="/blog" className="inline-flex items-center gap-2 text-slate-500 hover:text-sky-600 transition-colors font-medium">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                      </svg>
                      Back to Blog
                    </Link>
                  </div>

                </div>
              </article>

              {/* ── SIDEBAR COLUMN ──────────────────────────────── */}
              <div className="w-full lg:w-80 xl:w-96 shrink-0 lg:self-stretch">
                <RecentArticlesSidebar
                  currentSlug={post.slug}
                  articles={post.sidebarArticles}
                  showCTA={post.showSidebarCTA ?? true}
                />
              </div>

            </div>
          </div>
        </div>

        <Footer />
      </div>
    </SEOWrapper>
  )
}
