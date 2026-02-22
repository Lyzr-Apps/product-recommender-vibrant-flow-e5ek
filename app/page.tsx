'use client'

import React, { useState, useEffect, useRef, useCallback } from 'react'
import { callAIAgent, extractText } from '@/lib/aiAgent'
import {
  uploadAndTrainDocument,
  getDocuments,
  deleteDocuments,
  crawlWebsite,
  validateFile,
  type RAGDocument
} from '@/lib/ragKnowledgeBase'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetTrigger,
} from '@/components/ui/sheet'
import {
  Send,
  Loader2,
  Database,
  Upload,
  Trash2,
  Globe,
  FileText,
  X,
  ChevronRight,
  Star,
  Check,
  AlertCircle,
  RefreshCw,
  ArrowDown,
  Sparkles,
  Package,
  Layers,
  Zap,
} from 'lucide-react'

// Constants
const AGENT_ID = '699ad442d78dffdb6dea55c6'
const RAG_ID = '699ad42de12ce16820313fbd'

// Theme
const THEME_VARS = {
  '--background': '0 0% 99%',
  '--foreground': '30 5% 15%',
  '--card': '0 0% 100%',
  '--card-foreground': '30 5% 15%',
  '--primary': '40 30% 45%',
  '--primary-foreground': '0 0% 100%',
  '--secondary': '30 10% 95%',
  '--secondary-foreground': '30 5% 20%',
  '--accent': '40 40% 50%',
  '--accent-foreground': '0 0% 100%',
  '--muted': '30 8% 92%',
  '--muted-foreground': '30 5% 50%',
  '--border': '30 10% 88%',
  '--input': '30 8% 82%',
  '--ring': '40 30% 45%',
  '--destructive': '0 50% 45%',
  '--radius': '0rem',
} as React.CSSProperties

// Types
interface ProductItem {
  name?: string
  description?: string
  features?: string[]
  fit_reason?: string
}

interface ParsedResponse {
  responseText: string
  products: ProductItem[]
  isComparison: boolean
}

interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  products: ProductItem[]
  isComparison: boolean
  isError: boolean
  timestamp: number
}

// Sample data
const SAMPLE_MESSAGES: ChatMessage[] = [
  {
    id: 'sample-1',
    role: 'user',
    content: 'What plan would you recommend for a small team of 5 people?',
    products: [],
    isComparison: false,
    isError: false,
    timestamp: Date.now() - 60000,
  },
  {
    id: 'sample-2',
    role: 'assistant',
    content: 'Based on your team size and typical small-team needs, I would recommend the **Starter Pro** plan. Here is why it is an excellent fit for your team:',
    products: [
      {
        name: 'Starter Pro',
        description: 'Designed for growing teams of 3-10 members with collaborative features and priority support.',
        features: ['Up to 10 team seats', 'Real-time collaboration', 'Priority email support', '50GB cloud storage', 'Advanced analytics dashboard'],
        fit_reason: 'Perfect for your 5-person team with room to grow, includes all essential collaboration tools without enterprise-level pricing.',
      },
    ],
    isComparison: false,
    isError: false,
    timestamp: Date.now() - 55000,
  },
  {
    id: 'sample-3',
    role: 'user',
    content: 'How does that compare to the Business plan?',
    products: [],
    isComparison: false,
    isError: false,
    timestamp: Date.now() - 40000,
  },
  {
    id: 'sample-4',
    role: 'assistant',
    content: 'Here is a detailed comparison between the **Starter Pro** and **Business** plans to help you decide:',
    products: [
      {
        name: 'Starter Pro',
        description: 'Ideal for small teams getting started with collaborative workflows.',
        features: ['Up to 10 seats', '50GB storage', 'Priority email support', 'Basic analytics', 'Standard integrations'],
        fit_reason: 'Cost-effective for teams under 10 that need core features without overhead.',
      },
      {
        name: 'Business',
        description: 'Comprehensive solution for scaling organizations that need advanced controls.',
        features: ['Up to 50 seats', '500GB storage', '24/7 phone support', 'Advanced analytics + BI', 'Custom integrations & API', 'SSO & RBAC'],
        fit_reason: 'Ideal if you anticipate rapid growth or need advanced security and compliance features.',
      },
    ],
    isComparison: true,
    isError: false,
    timestamp: Date.now() - 35000,
  },
]

const SUGGESTION_CHIPS = [
  'Help me choose a plan',
  'Compare your services',
  'What is best for small teams?',
  'Show me enterprise solutions',
]

// Markdown renderer
function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-2">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### '))
          return (
            <h4 key={i} className="font-medium text-sm mt-3 mb-1 tracking-wider font-serif">
              {line.slice(4)}
            </h4>
          )
        if (line.startsWith('## '))
          return (
            <h3 key={i} className="font-medium text-base mt-3 mb-1 tracking-wider font-serif">
              {line.slice(3)}
            </h3>
          )
        if (line.startsWith('# '))
          return (
            <h2 key={i} className="font-medium text-lg mt-4 mb-2 tracking-wider font-serif">
              {line.slice(2)}
            </h2>
          )
        if (line.startsWith('- ') || line.startsWith('* '))
          return (
            <li key={i} className="ml-4 list-disc text-sm leading-relaxed font-light">
              {formatInline(line.slice(2))}
            </li>
          )
        if (/^\d+\.\s/.test(line))
          return (
            <li key={i} className="ml-4 list-decimal text-sm leading-relaxed font-light">
              {formatInline(line.replace(/^\d+\.\s/, ''))}
            </li>
          )
        if (!line.trim()) return <div key={i} className="h-1" />
        return (
          <p key={i} className="text-sm leading-relaxed font-light">
            {formatInline(line)}
          </p>
        )
      })}
    </div>
  )
}

function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="font-medium">
        {part}
      </strong>
    ) : (
      part
    )
  )
}

// Product card component
function ProductCard({ product, index }: { product: ProductItem; index: number }) {
  const features = Array.isArray(product?.features) ? product.features : []
  return (
    <Card className="border border-border bg-card shadow-sm hover:shadow-md transition-shadow duration-300">
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-2">
          <CardTitle className="text-base font-medium tracking-wider font-serif">
            {product?.name ?? 'Product'}
          </CardTitle>
          <Badge variant="secondary" className="text-xs tracking-wider font-light shrink-0">
            {String(index + 1).padStart(2, '0')}
          </Badge>
        </div>
        {product?.description && (
          <p className="text-sm text-muted-foreground font-light leading-relaxed mt-1">
            {product.description}
          </p>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        {features.length > 0 && (
          <div>
            <p className="text-xs uppercase tracking-widest text-muted-foreground mb-2 font-normal">Key Features</p>
            <ul className="space-y-1.5">
              {features.map((feat, fi) => (
                <li key={fi} className="flex items-start gap-2 text-sm font-light">
                  <Check className="h-3.5 w-3.5 mt-0.5 shrink-0 text-primary" />
                  <span>{typeof feat === 'string' ? feat : String(feat)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {product?.fit_reason && (
          <div className="pt-3 border-t border-border">
            <p className="text-xs uppercase tracking-widest text-muted-foreground mb-1.5 font-normal">Why This Fits</p>
            <p className="text-sm font-light leading-relaxed text-foreground">{product.fit_reason}</p>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

// Comparison table component
function ComparisonView({ products }: { products: ProductItem[] }) {
  const safeProducts = Array.isArray(products) ? products : []
  if (safeProducts.length < 2) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
        {safeProducts.map((p, i) => (
          <ProductCard key={i} product={p} index={i} />
        ))}
      </div>
    )
  }

  const allFeatures: string[] = []
  safeProducts.forEach((p) => {
    const feats = Array.isArray(p?.features) ? p.features : []
    feats.forEach((f) => {
      const fStr = typeof f === 'string' ? f : String(f)
      if (!allFeatures.includes(fStr)) allFeatures.push(fStr)
    })
  })

  return (
    <div className="mt-4 space-y-4">
      <div className="overflow-x-auto">
        <table className="w-full text-sm border border-border">
          <thead>
            <tr className="bg-secondary">
              <th className="text-left p-3 font-normal tracking-wider text-xs uppercase text-muted-foreground border-b border-border">Feature</th>
              {safeProducts.map((p, i) => (
                <th key={i} className="text-center p-3 font-medium tracking-wider text-xs uppercase border-b border-border font-serif">
                  {p?.name ?? `Option ${i + 1}`}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {allFeatures.map((feat, fi) => (
              <tr key={fi} className={fi % 2 === 0 ? 'bg-card' : 'bg-secondary/50'}>
                <td className="p-3 font-light text-sm border-b border-border">{feat}</td>
                {safeProducts.map((p, pi) => {
                  const pFeats = Array.isArray(p?.features) ? p.features : []
                  const has = pFeats.some((f) => (typeof f === 'string' ? f : String(f)) === feat)
                  return (
                    <td key={pi} className="text-center p-3 border-b border-border">
                      {has ? (
                        <Check className="h-4 w-4 mx-auto text-primary" />
                      ) : (
                        <X className="h-4 w-4 mx-auto text-muted-foreground/40" />
                      )}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {safeProducts.map((p, i) => (
          <div key={i} className="p-4 border border-border bg-card">
            <p className="text-xs uppercase tracking-widest text-muted-foreground mb-1 font-normal">{p?.name ?? `Option ${i + 1}`}</p>
            <p className="text-sm font-light leading-relaxed">{p?.description ?? ''}</p>
            {p?.fit_reason && (
              <p className="text-sm font-light leading-relaxed mt-2 text-primary">{p.fit_reason}</p>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

// Typing indicator
function TypingIndicator() {
  return (
    <div className="flex items-center gap-3 py-4 px-1">
      <div className="w-8 h-8 bg-primary/10 flex items-center justify-center">
        <Sparkles className="h-4 w-4 text-primary" />
      </div>
      <div className="flex items-center gap-1.5">
        <span className="w-2 h-2 bg-primary/60 animate-bounce" style={{ animationDelay: '0ms' }} />
        <span className="w-2 h-2 bg-primary/60 animate-bounce" style={{ animationDelay: '150ms' }} />
        <span className="w-2 h-2 bg-primary/60 animate-bounce" style={{ animationDelay: '300ms' }} />
      </div>
      <span className="text-xs text-muted-foreground tracking-wider font-light">Thinking</span>
    </div>
  )
}

// Knowledge Base Panel
function KBPanel({
  ragDocs,
  kbLoading,
  kbError,
  onUpload,
  onDelete,
  onCrawl,
  onRefresh,
}: {
  ragDocs: RAGDocument[]
  kbLoading: boolean
  kbError: string | null
  onUpload: (file: File) => void
  onDelete: (name: string) => void
  onCrawl: (url: string) => void
  onRefresh: () => void
}) {
  const [crawlUrl, setCrawlUrl] = useState('')
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      const validation = validateFile(file)
      if (!validation.valid) {
        return
      }
      onUpload(file)
      e.target.value = ''
    }
  }

  const handleCrawl = () => {
    if (crawlUrl.trim()) {
      onCrawl(crawlUrl.trim())
      setCrawlUrl('')
    }
  }

  return (
    <div className="flex flex-col h-full">
      <div className="space-y-6 flex-1 overflow-y-auto pr-1">
        {/* Upload Section */}
        <div>
          <p className="text-xs uppercase tracking-widest text-muted-foreground mb-3 font-normal">Upload Document</p>
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.docx,.txt"
            onChange={handleFileChange}
            className="hidden"
          />
          <Button
            variant="outline"
            className="w-full justify-center gap-2 border-dashed border-border h-20 tracking-wider text-xs font-light"
            onClick={() => fileInputRef.current?.click()}
            disabled={kbLoading}
          >
            {kbLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Upload className="h-4 w-4" />
            )}
            <span>PDF, DOCX, or TXT</span>
          </Button>
        </div>

        <Separator />

        {/* Crawl Section */}
        <div>
          <p className="text-xs uppercase tracking-widest text-muted-foreground mb-3 font-normal">Crawl Website</p>
          <div className="flex gap-2">
            <Input
              placeholder="https://example.com"
              value={crawlUrl}
              onChange={(e) => setCrawlUrl(e.target.value)}
              className="text-sm font-light"
            />
            <Button
              variant="outline"
              size="icon"
              onClick={handleCrawl}
              disabled={kbLoading || !crawlUrl.trim()}
            >
              {kbLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Globe className="h-4 w-4" />}
            </Button>
          </div>
        </div>

        <Separator />

        {/* Documents List */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <p className="text-xs uppercase tracking-widest text-muted-foreground font-normal">Documents</p>
            <Button variant="ghost" size="icon" onClick={onRefresh} disabled={kbLoading} className="h-7 w-7">
              <RefreshCw className={`h-3.5 w-3.5 ${kbLoading ? 'animate-spin' : ''}`} />
            </Button>
          </div>

          {kbError && (
            <div className="flex items-center gap-2 text-sm text-destructive mb-3 p-2 bg-destructive/5 border border-destructive/20">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span className="font-light text-xs">{kbError}</span>
            </div>
          )}

          {ragDocs.length === 0 && !kbLoading && (
            <p className="text-sm text-muted-foreground font-light text-center py-6">No documents uploaded yet.</p>
          )}

          {kbLoading && ragDocs.length === 0 && (
            <div className="space-y-2">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-12 animate-pulse bg-muted" />
              ))}
            </div>
          )}

          <div className="space-y-2">
            {ragDocs.map((doc, idx) => (
              <div
                key={doc?.id ?? idx}
                className="flex items-center justify-between p-3 border border-border bg-secondary/30 group"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <FileText className="h-4 w-4 text-muted-foreground shrink-0" />
                  <span className="text-sm font-light truncate">{doc?.fileName ?? 'Unknown'}</span>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 opacity-0 group-hover:opacity-100 transition-opacity shrink-0"
                  onClick={() => doc?.fileName && onDelete(doc.fileName)}
                  disabled={kbLoading}
                >
                  <Trash2 className="h-3.5 w-3.5 text-destructive" />
                </Button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

// Error Boundary
class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, error: '' }
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error: error.message }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
          <div className="text-center p-8 max-w-md">
            <h2 className="text-xl font-medium mb-2 tracking-wider font-serif">Something went wrong</h2>
            <p className="text-muted-foreground mb-4 text-sm font-light">{this.state.error}</p>
            <button
              onClick={() => this.setState({ hasError: false, error: '' })}
              className="px-4 py-2 bg-primary text-primary-foreground text-sm tracking-wider font-light"
            >
              Try again
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

// Main Page
export default function Page() {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [inputValue, setInputValue] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [sessionId, setSessionId] = useState<string>('')
  const [showSampleData, setShowSampleData] = useState(false)
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)
  const [showScrollButton, setShowScrollButton] = useState(false)

  // KB state
  const [ragDocs, setRagDocs] = useState<RAGDocument[]>([])
  const [kbLoading, setKbLoading] = useState(false)
  const [kbError, setKbError] = useState<string | null>(null)
  const [kbOpen, setKbOpen] = useState(false)

  const chatEndRef = useRef<HTMLDivElement>(null)
  const scrollContainerRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  // Session init
  useEffect(() => {
    setSessionId(crypto.randomUUID())
  }, [])

  // Scroll to bottom
  const scrollToBottom = useCallback(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [])

  useEffect(() => {
    scrollToBottom()
  }, [messages, isLoading, scrollToBottom])

  // Track scroll position
  useEffect(() => {
    const container = scrollContainerRef.current
    if (!container) return
    const handleScroll = () => {
      const { scrollTop, scrollHeight, clientHeight } = container
      setShowScrollButton(scrollHeight - scrollTop - clientHeight > 100)
    }
    container.addEventListener('scroll', handleScroll)
    return () => container.removeEventListener('scroll', handleScroll)
  }, [])

  // KB operations
  const fetchKBDocs = useCallback(async () => {
    setKbLoading(true)
    setKbError(null)
    const res = await getDocuments(RAG_ID)
    if (res.success) {
      setRagDocs(Array.isArray(res.documents) ? res.documents : [])
    } else {
      setKbError(res.error ?? 'Failed to fetch documents')
    }
    setKbLoading(false)
  }, [])

  useEffect(() => {
    if (kbOpen) fetchKBDocs()
  }, [kbOpen, fetchKBDocs])

  const handleKBUpload = async (file: File) => {
    setKbLoading(true)
    setKbError(null)
    const res = await uploadAndTrainDocument(RAG_ID, file)
    if (res.success) {
      await fetchKBDocs()
    } else {
      setKbError(res.error ?? 'Upload failed')
    }
    setKbLoading(false)
  }

  const handleKBDelete = async (name: string) => {
    setKbLoading(true)
    setKbError(null)
    const res = await deleteDocuments(RAG_ID, [name])
    if (res.success) {
      setRagDocs((prev) => prev.filter((d) => d.fileName !== name))
    } else {
      setKbError(res.error ?? 'Delete failed')
    }
    setKbLoading(false)
  }

  const handleKBCrawl = async (url: string) => {
    setKbLoading(true)
    setKbError(null)
    const res = await crawlWebsite(RAG_ID, url)
    if (res.success) {
      await fetchKBDocs()
    } else {
      setKbError(res.error ?? 'Crawl failed')
    }
    setKbLoading(false)
  }

  // Parse agent response
  const parseAgentResponse = (result: any): ParsedResponse => {
    let parsed = result?.response?.result
    if (typeof parsed === 'string') {
      try {
        parsed = JSON.parse(parsed)
      } catch {
        // use as-is
      }
    }

    const responseText =
      typeof parsed === 'object' && parsed !== null
        ? parsed.response || extractText(result.response)
        : extractText(result.response)

    const products =
      typeof parsed === 'object' && parsed !== null && Array.isArray(parsed.products)
        ? parsed.products
        : []

    const isComparison =
      typeof parsed === 'object' && parsed !== null ? Boolean(parsed.is_comparison) : false

    return { responseText, products, isComparison }
  }

  // Send message
  const sendMessage = async (text: string) => {
    if (!text.trim() || isLoading) return

    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      content: text.trim(),
      products: [],
      isComparison: false,
      isError: false,
      timestamp: Date.now(),
    }

    setMessages((prev) => [...prev, userMsg])
    setInputValue('')
    setIsLoading(true)
    setActiveAgentId(AGENT_ID)

    try {
      const result = await callAIAgent(text.trim(), AGENT_ID, { session_id: sessionId })

      if (result.success) {
        const { responseText, products, isComparison } = parseAgentResponse(result)
        const assistantMsg: ChatMessage = {
          id: crypto.randomUUID(),
          role: 'assistant',
          content: responseText || 'I have processed your request.',
          products,
          isComparison,
          isError: false,
          timestamp: Date.now(),
        }
        setMessages((prev) => [...prev, assistantMsg])
      } else {
        const errorMsg: ChatMessage = {
          id: crypto.randomUUID(),
          role: 'assistant',
          content: result.error ?? 'Something went wrong. Please try again.',
          products: [],
          isComparison: false,
          isError: true,
          timestamp: Date.now(),
        }
        setMessages((prev) => [...prev, errorMsg])
      }
    } catch {
      const errorMsg: ChatMessage = {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: 'A network error occurred. Please try again.',
        products: [],
        isComparison: false,
        isError: true,
        timestamp: Date.now(),
      }
      setMessages((prev) => [...prev, errorMsg])
    } finally {
      setIsLoading(false)
      setActiveAgentId(null)
      inputRef.current?.focus()
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      sendMessage(inputValue)
    }
  }

  const displayMessages = showSampleData && messages.length === 0 ? SAMPLE_MESSAGES : messages
  const showWelcome = displayMessages.length === 0 && !isLoading

  return (
    <ErrorBoundary>
      <div style={THEME_VARS} className="min-h-screen bg-background text-foreground flex flex-col">
        {/* Header */}
        <header className="border-b border-border bg-card px-6 py-4 shrink-0">
          <div className="max-w-4xl mx-auto flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 bg-primary flex items-center justify-center">
                <Sparkles className="h-4 w-4 text-primary-foreground" />
              </div>
              <div>
                <h1 className="text-lg font-medium tracking-widest font-serif uppercase">Product Advisor</h1>
                <p className="text-xs text-muted-foreground tracking-wider font-light">Intelligent Recommendations</p>
              </div>
            </div>

            <div className="flex items-center gap-4">
              {/* Sample Data Toggle */}
              <div className="flex items-center gap-2">
                <Label htmlFor="sample-toggle" className="text-xs tracking-wider text-muted-foreground font-light cursor-pointer">
                  Sample Data
                </Label>
                <Switch
                  id="sample-toggle"
                  checked={showSampleData}
                  onCheckedChange={setShowSampleData}
                />
              </div>

              {/* KB Sheet Trigger */}
              <Sheet open={kbOpen} onOpenChange={setKbOpen}>
                <SheetTrigger asChild>
                  <Button variant="outline" size="sm" className="gap-2 tracking-wider text-xs font-light">
                    <Database className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Knowledge Base</span>
                  </Button>
                </SheetTrigger>
                <SheetContent side="right" className="w-full sm:max-w-md">
                  <SheetHeader className="mb-6">
                    <SheetTitle className="tracking-wider font-serif font-medium">Knowledge Base</SheetTitle>
                    <SheetDescription className="font-light tracking-wider text-xs">
                      Manage documents that power product recommendations.
                    </SheetDescription>
                  </SheetHeader>
                  <KBPanel
                    ragDocs={ragDocs}
                    kbLoading={kbLoading}
                    kbError={kbError}
                    onUpload={handleKBUpload}
                    onDelete={handleKBDelete}
                    onCrawl={handleKBCrawl}
                    onRefresh={fetchKBDocs}
                  />
                </SheetContent>
              </Sheet>
            </div>
          </div>
        </header>

        {/* Chat Area */}
        <div className="flex-1 flex flex-col max-w-4xl w-full mx-auto relative">
          <div ref={scrollContainerRef} className="flex-1 overflow-y-auto px-4 sm:px-6 py-6">
            {/* Welcome State */}
            {showWelcome && (
              <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-4">
                <div className="w-16 h-16 bg-primary/10 flex items-center justify-center mb-6">
                  <Package className="h-8 w-8 text-primary" />
                </div>
                <h2 className="text-2xl font-medium tracking-widest font-serif mb-3">Welcome</h2>
                <p className="text-muted-foreground font-light leading-relaxed max-w-md mb-8 tracking-wide text-sm">
                  I can help you find the perfect product or plan for your needs. Describe what you are looking for, and I will provide tailored recommendations.
                </p>
                <div className="flex flex-wrap justify-center gap-3 max-w-lg">
                  {SUGGESTION_CHIPS.map((chip) => (
                    <button
                      key={chip}
                      onClick={() => sendMessage(chip)}
                      className="px-4 py-2.5 border border-border bg-card text-sm font-light tracking-wider text-foreground hover:bg-secondary hover:border-primary/30 transition-all duration-300"
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Messages */}
            {displayMessages.map((msg) => (
              <div key={msg.id} className={`mb-6 ${msg.role === 'user' ? 'flex justify-end' : 'flex justify-start'}`}>
                {msg.role === 'user' ? (
                  <div className="max-w-[80%] sm:max-w-[70%]">
                    <div className="bg-primary text-primary-foreground px-5 py-3">
                      <p className="text-sm font-light leading-relaxed tracking-wide">{msg.content}</p>
                    </div>
                    <p className="text-[10px] text-muted-foreground mt-1.5 text-right tracking-wider font-light">You</p>
                  </div>
                ) : (
                  <div className="max-w-[90%] sm:max-w-[85%]">
                    <div className="flex items-start gap-3">
                      <div className="w-8 h-8 bg-primary/10 flex items-center justify-center shrink-0 mt-0.5">
                        <Sparkles className="h-4 w-4 text-primary" />
                      </div>
                      <div className="flex-1 min-w-0">
                        {msg.isError ? (
                          <div className="p-4 border border-destructive/20 bg-destructive/5">
                            <div className="flex items-center gap-2 mb-2">
                              <AlertCircle className="h-4 w-4 text-destructive shrink-0" />
                              <span className="text-xs uppercase tracking-widest text-destructive font-normal">Error</span>
                            </div>
                            <p className="text-sm font-light text-foreground">{msg.content}</p>
                            <Button
                              variant="outline"
                              size="sm"
                              className="mt-3 gap-2 text-xs tracking-wider font-light"
                              onClick={() => {
                                const lastUserMsg = messages.filter((m) => m.role === 'user').pop()
                                if (lastUserMsg) sendMessage(lastUserMsg.content)
                              }}
                            >
                              <RefreshCw className="h-3 w-3" />
                              Retry
                            </Button>
                          </div>
                        ) : (
                          <div>
                            <div className="text-foreground">{renderMarkdown(msg.content)}</div>
                            {/* Product Cards or Comparison */}
                            {Array.isArray(msg.products) && msg.products.length > 0 && (
                              msg.isComparison ? (
                                <ComparisonView products={msg.products} />
                              ) : (
                                <div className={`grid gap-4 mt-4 ${msg.products.length === 1 ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2'}`}>
                                  {msg.products.map((product, pi) => (
                                    <ProductCard key={pi} product={product} index={pi} />
                                  ))}
                                </div>
                              )
                            )}
                          </div>
                        )}
                        <p className="text-[10px] text-muted-foreground mt-2 tracking-wider font-light">Product Advisor</p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ))}

            {/* Typing Indicator */}
            {isLoading && (
              <div className="mb-6 flex justify-start">
                <div className="flex items-start gap-3">
                  <TypingIndicator />
                </div>
              </div>
            )}

            <div ref={chatEndRef} />
          </div>

          {/* Scroll to bottom button */}
          {showScrollButton && (
            <button
              onClick={scrollToBottom}
              className="absolute bottom-24 right-6 w-9 h-9 bg-card border border-border shadow-md flex items-center justify-center hover:bg-secondary transition-colors"
            >
              <ArrowDown className="h-4 w-4 text-foreground" />
            </button>
          )}

          {/* Input Bar */}
          <div className="border-t border-border bg-card px-4 sm:px-6 py-4 shrink-0">
            <div className="flex items-center gap-3">
              <Input
                ref={inputRef}
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Describe what you are looking for..."
                disabled={isLoading}
                className="flex-1 text-sm font-light tracking-wide h-11 border-border"
              />
              <Button
                onClick={() => sendMessage(inputValue)}
                disabled={isLoading || !inputValue.trim()}
                className="h-11 px-5 gap-2 tracking-wider text-xs font-light"
              >
                {isLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                <span className="hidden sm:inline">Send</span>
              </Button>
            </div>
          </div>
        </div>

        {/* Agent Status Footer */}
        <footer className="border-t border-border bg-card/50 px-6 py-3 shrink-0">
          <div className="max-w-4xl mx-auto flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2">
                <div className={`w-2 h-2 ${activeAgentId ? 'bg-accent animate-pulse' : 'bg-primary/40'}`} />
                <span className="text-[10px] uppercase tracking-widest text-muted-foreground font-light">
                  Product Recommendation Agent
                </span>
              </div>
              <Separator orientation="vertical" className="h-3" />
              <span className="text-[10px] tracking-wider text-muted-foreground font-light">
                {activeAgentId ? 'Processing' : 'Ready'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Layers className="h-3 w-3 text-muted-foreground" />
              <span className="text-[10px] tracking-wider text-muted-foreground font-light">
                KB: {ragDocs.length > 0 ? `${ragDocs.length} docs` : 'Active'}
              </span>
            </div>
          </div>
        </footer>
      </div>
    </ErrorBoundary>
  )
}
