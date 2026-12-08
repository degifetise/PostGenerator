import { useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, Eraser, Save, Sparkles } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { MetadataForm } from '../components/MetadataForm'
import { CopyButton, CountdownBadge, LangBadge, PageHeader, Skeleton, Spinner } from '../components/ui'
import { useDebounce } from '../hooks/useDebounce'
import { useSettings, useTemplates } from '../hooks/useSettings'
import { api } from '../services/api'
import type { GenerateResponse, LangSetting, Style } from '../types'
import { emptyMetaForm, formToMeta, metaToForm, type MetaForm } from '../utils/format'

const MIN_CHARS = 30 // never send incomplete content to the AI
const DEBOUNCE_MS = 1500 // 1.5 seconds after the user stops typing
const TELEGRAM_LIMIT = 4096

export function GeneratePost() {
  const queryClient = useQueryClient()
  const settingsQuery = useSettings()
  const templatesQuery = useTemplates()
  const settings = settingsQuery.data
  const templates = templatesQuery.data ?? []

  // ---- inputs ----------------------------------------------------------
  const [source, setSource] = useState('')
  const [temp, setTemp] = useState('') // TEMPORARY instruction: never saved to settings
  const [templateId, setTemplateId] = useState('') // '' = use the default template
  const [language, setLanguage] = useState<'' | LangSetting>('') // '' = use saved setting
  const [style, setStyle] = useState<'' | Style>('')

  // ---- output ----------------------------------------------------------
  const [result, setResult] = useState<GenerateResponse | null>(null)
  const [content, setContent] = useState('')
  const [title, setTitle] = useState('')
  const [metaForm, setMetaForm] = useState<MetaForm>(emptyMetaForm)
  const [loading, setLoading] = useState(false)
  const [revealing, setRevealing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [savedPostId, setSavedPostId] = useState<string | null>(null)

  // ---- request bookkeeping ----------------------------------------------
  const requestCounter = useRef(0) // newest request wins; older answers are ignored
  const abortRef = useRef<AbortController | null>(null)
  const lastSignature = useRef('') // identical inputs are never sent twice
  const metaSource = useRef('') // the source text the current metadata was read from

  useEffect(() => {
    if (!result || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setRevealing(false)
      return
    }
    setRevealing(true)
    const timeout = window.setTimeout(() => setRevealing(false), 600)
    return () => window.clearTimeout(timeout)
  }, [result])

  const debouncedSource = useDebounce(source, DEBOUNCE_MS)
  const debouncedTemp = useDebounce(temp, DEBOUNCE_MS)
  const typing = source !== debouncedSource || temp !== debouncedTemp

  /** Always points at the newest closure, so the effect below reads fresh state. */
  const runRef = useRef<(force: boolean) => Promise<void>>(async () => {})
  runRef.current = async (force: boolean) => {
    const text = source.trim()
    if (text.length < MIN_CHARS) {
      if (force) toast.error(`Paste at least ${MIN_CHARS} characters of scholarship information first.`)
      return
    }
    const signature = JSON.stringify([text, temp.trim(), templateId, language, style])
    if (!force && signature === lastSignature.current) return // duplicate request
    lastSignature.current = signature

    abortRef.current?.abort() // cancel the older request
    const controller = new AbortController()
    abortRef.current = controller
    const id = ++requestCounter.current

    setLoading(true)
    setError(null)
    try {
      // Same source text as last time -> keep (and honour edits to) the details
      // instead of asking the AI to read them again.
      const reuseMeta = result !== null && metaSource.current === text
      const response = await api.generate(
        {
          source_text: text,
          temporary_instruction: temp.trim() || null,
          template_id: templateId || null,
          language: language || null,
          style: style || null,
          metadata: reuseMeta ? formToMeta(metaForm) : null,
        },
        controller.signal,
      )
      if (id !== requestCounter.current) return // a newer request exists: drop this answer
      if (metaSource.current !== text) setSavedPostId(null) // a different announcement
      metaSource.current = text
      setResult(response)
      setContent(response.content)
      setTitle(response.title)
      setMetaForm(metaToForm(response.metadata))
      setLoading(false)
    } catch (err) {
      if ((err as Error).name === 'AbortError' || id !== requestCounter.current) return
      lastSignature.current = '' // allow the same inputs to be retried
      setError(err instanceof Error ? err.message : 'Generation failed.')
      setLoading(false)
    }
  }

  // Automatic generation: runs once the debounced inputs settle.
  useEffect(() => {
    if (settings && settings.auto_generate === false) return
    void runRef.current(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedSource, debouncedTemp, templateId, language, style, settings?.auto_generate])

  useEffect(() => () => abortRef.current?.abort(), [])

  async function save() {
    if (!result || !content.trim()) return
    setSaving(true)
    try {
      const metadata = formToMeta(metaForm)
      if (savedPostId) {
        await api.updatePost(savedPostId, { title: title.trim() || result.title, content, metadata })
        toast.success('Saved post updated')
      } else {
        const post = await api.createPost({
          title: title.trim() || result.title,
          content,
          source_text: source.trim(),
          language: result.language,
          style: result.style,
          template_id: result.template_id,
          ai_model: result.ai_model,
          history_id: result.history_id,
          metadata,
        })
        setSavedPostId(post.id)
        toast.success('Post saved')
      }
      for (const key of ['posts', 'dashboard', 'facets', 'deadlines', 'history']) {
        void queryClient.invalidateQueries({ queryKey: [key] })
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save the post.')
    } finally {
      setSaving(false)
    }
  }

  function clearAll() {
    abortRef.current?.abort()
    requestCounter.current++
    lastSignature.current = ''
    metaSource.current = ''
    setSource('')
    setTemp('')
    setResult(null)
    setContent('')
    setTitle('')
    setMetaForm(emptyMetaForm)
    setError(null)
    setLoading(false)
    setSavedPostId(null)
  }

  const defaultTemplate = templates.find((t) => t.is_default)
  const tooLong = content.length > TELEGRAM_LIMIT

  return (
    <>
      <PageHeader
        title="Generate Post"
        subtitle="Paste the scholarship information. Your saved instructions are applied automatically."
        actions={
          <button className="btn-outline" onClick={clearAll} disabled={!source && !result}>
            <Eraser className="h-4 w-4" /> Clear
          </button>
        }
      />

      <div className="grid gap-5 lg:grid-cols-2">
        {/* ------------------------------ INPUT ------------------------------ */}
        <section className="card space-y-4 p-5">
          <div>
            <label className="label" htmlFor="source">
              Scholarship information
            </label>
            <textarea
              id="source"
              className="input min-h-[240px] resize-y"
              placeholder="Paste the raw scholarship text here (English, Amharic or mixed)..."
              value={source}
              maxLength={20000}
              onChange={(e) => setSource(e.target.value)}
            />
            <div className="mt-1 flex justify-between text-xs text-muted">
              <span>
                {source.trim().length < MIN_CHARS
                  ? `At least ${MIN_CHARS} characters needed`
                  : typing && settings?.auto_generate !== false
                    ? 'Waiting until you stop typing...'
                    : ' '}
              </span>
              <span>{source.length.toLocaleString()} / 20,000</span>
            </div>
          </div>

          <div>
            <label className="label" htmlFor="temp">
              Temporary instruction (this post only)
            </label>
            <input
              id="temp"
              className="input"
              placeholder="e.g. Make this post shorter / Write in Amharic / Remove the promotional footer"
              value={temp}
              maxLength={1000}
              onChange={(e) => setTemp(e.target.value)}
            />
            <p className="mt-1 text-xs text-muted">
              Never saved. Your saved defaults are used again as soon as you clear this box.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="label" htmlFor="tpl">
                Template
              </label>
              <select id="tpl" className="input" value={templateId} onChange={(e) => setTemplateId(e.target.value)}>
                <option value="">{defaultTemplate ? `Default (${defaultTemplate.name})` : 'Saved defaults'}</option>
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="lang">
                Language
              </label>
              <select id="lang" className="input" value={language} onChange={(e) => setLanguage(e.target.value as '' | LangSetting)}>
                <option value="">Saved ({settings?.preferred_language ?? 'auto'})</option>
                <option value="auto">Auto / follow instructions</option>
                <option value="en">English</option>
                <option value="am">አማርኛ (Amharic)</option>
              </select>
            </div>
            <div>
              <label className="label" htmlFor="style">
                Style
              </label>
              <select id="style" className="input" value={style} onChange={(e) => setStyle(e.target.value as '' | Style)}>
                <option value="">Saved ({settings?.default_post_style ?? 'standard'})</option>
                <option value="compact">Compact</option>
                <option value="standard">Standard</option>
                <option value="detailed">Detailed</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button className="btn-gold" onClick={() => void runRef.current(true)} disabled={loading}>
              {loading ? <Spinner /> : <Sparkles className="h-4 w-4" />} Generate
            </button>
            <span className="text-xs text-muted">
              {settings?.auto_generate === false
                ? 'Automatic generation is off (see Settings).'
                : 'Generates automatically 1.5 seconds after you stop typing.'}
            </span>
          </div>
        </section>

        {/* ------------------------------ OUTPUT ----------------------------- */}
        <section className="card space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold text-ink">Your Telegram post</h2>
            <div className="flex items-center gap-2">
              {result && <CountdownBadge countdown={result.countdown} />}
              {result && <LangBadge lang={result.language} />}
            </div>
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p>{error}</p>
                <button className="mt-1 text-xs font-semibold underline" onClick={() => void runRef.current(true)}>
                  Try again
                </button>
              </div>
            </div>
          )}

          {loading && !result ? (
            <div className="space-y-3" role="status" aria-label="Generating">
              <p className="flex items-center gap-2 text-sm font-medium text-accent">
                <Spinner /> Gemini is writing...
              </p>
              {[...Array(8)].map((_, i) => (
                <Skeleton key={i} className={`h-4 ${i % 3 === 2 ? 'w-2/3' : 'w-full'}`} />
              ))}
            </div>
          ) : !result ? (
            <div className="rounded-lg border border-dashed border-line px-4 py-14 text-center text-sm text-muted">
              Your generated post will appear here.
            </div>
          ) : (
            <div className="page-enter space-y-4">
              {loading && (
                <div className="flex items-center gap-2 rounded-lg border border-line bg-surface-2 px-3 py-2 text-xs text-muted" role="status">
                  <Spinner className="h-3.5 w-3.5" /> Gemini is writing...
                  <Skeleton className="ml-auto h-2 w-16" />
                </div>
              )}
              <div>
                <label className="label" htmlFor="title">
                  Title (used in Saved Posts)
                </label>
                <input id="title" className="input" value={title} maxLength={300} onChange={(e) => setTitle(e.target.value)} />
              </div>
              <div className="relative">
                <div className="mb-1 flex items-center justify-between">
                  <label className="label !mb-0" htmlFor="content">
                    Edit before you copy
                  </label>
                  {revealing && (
                    <button type="button" className="text-xs font-semibold text-accent hover:underline" onClick={() => setRevealing(false)}>
                      Skip reveal
                    </button>
                  )}
                </div>
                <div className="relative">
                  <textarea
                    id="content"
                    className={`input min-h-[360px] resize-y font-sans ${revealing ? 'text-transparent caret-transparent' : ''}`}
                    value={content}
                    onFocus={() => setRevealing(false)}
                    onChange={(e) => setContent(e.target.value)}
                  />
                  {revealing && (
                    <div className="result-reveal pointer-events-none absolute inset-0 px-3 py-2.5 text-sm text-ink" aria-hidden="true">
                      {content.split(/\r?\n/).map((line, index) => (
                        <span
                          key={index}
                          className="result-line"
                          style={{ animationDelay: `${Math.min(index * 35, 350)}ms` }}
                        >
                          {line || '\u00a0'}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                <p className={`mt-1 text-xs ${tooLong ? 'counter-warning font-semibold text-red-600' : 'text-muted'}`}>
                  {content.length.toLocaleString()} / {TELEGRAM_LIMIT} characters (Telegram limit)
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <CopyButton text={content} label="Copy post" />
                <button className="btn-primary" onClick={save} disabled={saving || !content.trim()}>
                  {saving ? <Spinner /> : <Save className="h-4 w-4" />} {savedPostId ? 'Update saved post' : 'Save post'}
                </button>
              </div>

              {result.warnings.length > 0 && (
                <ul className="space-y-1 rounded-lg bg-amber-50 p-3 text-xs text-amber-900">
                  {result.warnings.map((w) => (
                    <li key={w}>- {w}</li>
                  ))}
                </ul>
              )}
              {result.missing_info.length > 0 && (
                <p className="text-xs text-muted">
                  Not found in the source: <span className="font-medium">{result.missing_info.join(', ')}</span>. The post
                  says so instead of guessing.
                </p>
              )}

              <details className="rounded-lg border border-line p-3">
                <summary className="cursor-pointer text-sm font-semibold text-ink">
                  Opportunity details and deadline
                </summary>
                <p className="mb-3 mt-2 text-xs text-muted">
                  Read from your text by the AI. Fix anything that is wrong, then press the button below - the headline
                  and countdown are recalculated from the real date. These details power search, filters and the
                  deadline tracker.
                </p>
                <MetadataForm value={metaForm} onChange={setMetaForm} timezone={settings?.timezone} />
                <button className="btn-outline btn-sm mt-3" onClick={() => void runRef.current(true)} disabled={loading}>
                  <Sparkles className="h-3.5 w-3.5" /> Apply details and regenerate
                </button>
              </details>
            </div>
          )}
        </section>
      </div>
    </>
  )
}
