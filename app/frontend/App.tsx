import { Fragment, useEffect, useState, type FormEvent } from 'react'
import { useDecideApproval, useGetHistory, useListApprovals, useListCases, useListSteps, useMarkAnswered, useRetryCase, useSaveStep } from './hooks/backend'
import { Button } from './lib/shadcn/button'
import { Input } from './lib/shadcn/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './lib/shadcn/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from './lib/shadcn/tabs'
import { Textarea } from './lib/shadcn/textarea'

type Approval = { id: number; reference: string; process: string; amount: string | null; reason: string }
type Case = {
  id: number; process: string; reference: string; contact_name: string; contact_email: string | null
  amount: string | null; status: string; step_no: number; next_due_at: string; last_error: string | null; can_retry: boolean
}
type Entry = { created_at: string; kind: string; title: string; detail: string }
type Step = { id: number; process: string; step_no: number; action: string; send_to: string; subject: string; body: string; wait_hours: number }

const STATUS: Record<string, [string, string]> = {
  open: ['Following up', 'bg-sky-100 text-sky-900'],
  needs_attention: ['Needs a person', 'bg-red-100 text-red-900'],
  waiting_approval: ['Waiting for approval', 'bg-amber-100 text-amber-900'],
  escalated: ['Escalated', 'bg-violet-100 text-violet-900'],
  answered: ['Answered', 'bg-emerald-100 text-emerald-900'],
  approved: ['Approved', 'bg-emerald-100 text-emerald-900'],
  rejected: ['Rejected', 'bg-zinc-200 text-zinc-800'],
}
const ACTION: Record<string, string> = { email: 'Email', escalate: 'Escalate', approval: 'Ask for approval' }
const EVENT: Record<string, string> = {
  approval: 'Asked for approval', approved: 'Approved', rejected: 'Rejected', answered: 'Marked as answered',
  problem: 'Stopped', needs_attention: 'Stopped', retried: 'Put back in line',
}

const money = (value: string | null) => (value === null ? '' : `$${Number(value).toFixed(2)}`)
const when = (value: string) => new Date(value).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
const message = (error: unknown) => (error instanceof Error ? error.message : String(error))

function Status({ value }: { value: string }) {
  const [label, color] = STATUS[value] ?? [value, 'bg-zinc-200 text-zinc-800']
  return <span className={`inline-block whitespace-nowrap rounded px-2 py-0.5 text-xs font-medium ${color}`}>{label}</span>
}

export default function App() {
  const approvals = useListApprovals()
  const cases = useListCases()
  const steps = useListSteps()
  const decide = useDecideApproval()
  const answer = useMarkAnswered()
  const [note, setNote] = useState('')
  const [openCase, setOpenCase] = useState<number | null>(null)
  // After a decision the list moves up. Without a short pause, a double click would also decide the payment that takes its place.
  const [paused, setPaused] = useState(false)

  const refresh = () => {
    approvals.trigger()
    cases.trigger()
  }
  useEffect(() => {
    refresh()
    steps.trigger()
    // Someone else, or the workflow, may have changed things while this tab was in the background.
    window.addEventListener('focus', refresh)
    return () => window.removeEventListener('focus', refresh)
  }, [])

  const act = async (work: () => Promise<{ changed: boolean }>, done: string, already: string) => {
    try {
      setNote((await work()).changed ? done : already)
    } catch (error) {
      setNote(`Not saved: ${message(error)}`)
    }
    refresh()
  }

  const decideOn = async (row: Approval, decision: 'approved' | 'rejected') => {
    if (paused) return
    setPaused(true)
    await act(() => decide.trigger({ id: row.id, decision }).result, `${row.reference} ${decision}`, `${row.reference} was already decided`)
    setTimeout(() => setPaused(false), 1200)
  }

  const pending = (approvals.data ?? []) as Approval[]
  const rows = (cases.data ?? []) as Case[]
  const stepRows = (steps.data ?? []) as Step[]
  const flagged = rows.filter((row) => row.status === 'needs_attention').length
  const loadError = approvals.error || cases.error || steps.error

  return (
    <main className="mx-auto min-h-screen max-w-6xl bg-background px-6 py-8 text-foreground">
      <header className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight">Follow-up desk</h1>
        <p className="mt-1 text-sm text-muted-foreground">Sample data. Messages are stored, not sent.</p>
      </header>

      {loadError && <p role="alert" className="mb-4 text-sm text-red-700">Could not load: {loadError}</p>}
      <p role="status" className="mb-2 min-h-5 text-sm font-medium">{note}</p>

      <Tabs defaultValue="approvals">
        <TabsList>
          <TabsTrigger value="approvals">Approvals ({pending.length})</TabsTrigger>
          <TabsTrigger value="cases">Cases{flagged > 0 && <> ({flagged}<span className="max-md:hidden"> flagged</span>)</>}</TabsTrigger>
          <TabsTrigger value="settings">Settings</TabsTrigger>
        </TabsList>

        <TabsContent value="approvals" className="mt-4">
          {!approvals.data && <p className="py-10 text-sm text-muted-foreground">Loading approvals</p>}
          {approvals.data && pending.length === 0 && <p className="py-10 text-sm text-muted-foreground">Nothing to approve right now.</p>}
          <ul className="divide-y rounded-md border bg-card empty:hidden">
            {pending.map((row) => (
              <li key={row.id} className="flex flex-wrap items-center gap-4 p-4">
                <div className="w-full md:w-auto md:min-w-64 md:flex-1">
                  <p className="text-sm font-medium">{row.reference} <span className="font-normal text-muted-foreground">{row.process}</span></p>
                  <p className="mt-1 text-sm">{row.reason}</p>
                </div>
                <p className="text-lg font-semibold tabular-nums md:w-24 md:text-right">{money(row.amount)}</p>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" disabled={paused} aria-label={`Reject ${row.reference}`}
                    onClick={() => decideOn(row, 'rejected')}>
                    Reject
                  </Button>
                  <Button size="sm" disabled={paused} aria-label={`Approve ${row.reference}`}
                    onClick={() => decideOn(row, 'approved')}>
                    Approve
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </TabsContent>

        <TabsContent value="cases" className="mt-4 rounded-md border bg-card">
          <Table className="max-md:block">
            <TableHeader className="max-md:hidden">
              <TableRow>
                <TableHead>Case</TableHead><TableHead>Contact</TableHead><TableHead className="text-right">Amount</TableHead>
                <TableHead>Status</TableHead><TableHead>Next step</TableHead><TableHead />
              </TableRow>
            </TableHeader>
            <TableBody className="max-md:block">
              {rows.map((row) => (
                <Fragment key={row.id}>
                  <TableRow className="max-md:flex max-md:flex-wrap max-md:items-center max-md:gap-x-3 max-md:py-2">
                    <TableCell className="max-md:py-1"><span className="font-medium">{row.reference}</span><br /><span className="text-xs text-muted-foreground">{row.process}</span></TableCell>
                    <TableCell className="max-md:py-1">{row.contact_name}</TableCell>
                    <TableCell className="text-right tabular-nums max-md:py-1">{money(row.amount)}</TableCell>
                    <TableCell className="max-md:w-full max-md:whitespace-normal max-md:py-1"><Status value={row.status} />{row.last_error && <p className="mt-1 text-xs text-red-700">{row.last_error}</p>}</TableCell>
                    <TableCell className="whitespace-nowrap text-sm max-md:py-1 max-md:empty:hidden">{row.status === 'open' && `Step ${row.step_no}, ${when(row.next_due_at)}`}</TableCell>
                    <TableCell className="max-md:py-1">
                      <div className="flex gap-2 md:justify-end">
                        {['open', 'waiting_approval', 'escalated', 'needs_attention'].includes(row.status) && (
                          <Button size="sm" variant="outline" disabled={answer.loading}
                            onClick={() => act(() => answer.trigger({ id: row.id }).result, `${row.reference} marked as answered, no more follow-ups`, `${row.reference} had already moved on`)}>
                            They answered
                          </Button>
                        )}
                        <Button size="sm" variant="outline" aria-expanded={openCase === row.id} aria-label={`${row.can_retry ? 'Fix' : 'History of'} ${row.reference}`}
                          onClick={() => setOpenCase(openCase === row.id ? null : row.id)}>
                          {openCase === row.id ? 'Close' : row.can_retry ? 'Fix' : 'History'}
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                  {openCase === row.id && (
                    <TableRow className="max-md:block">
                      <TableCell colSpan={6} className="max-md:block whitespace-normal bg-background">
                        <CaseDetails key={`${row.status} ${row.step_no}`} row={row} onRetried={(text) => { setNote(text); setOpenCase(null); refresh() }} />
                      </TableCell>
                    </TableRow>
                  )}
                </Fragment>
              ))}
            </TableBody>
          </Table>
        </TabsContent>

        <TabsContent value="settings" className="mt-4">
          <p className="mb-4 text-sm text-muted-foreground">Changes apply from the next run. Fields you can use: {'{reference} {contact_name} {amount} {process}'}</p>
          <ul className="divide-y rounded-md border bg-card empty:hidden">
            {stepRows.map((step) => (
              <StepRow key={step.id} step={step} onSaved={(text) => { setNote(text); steps.trigger() }} />
            ))}
          </ul>
        </TabsContent>
      </Tabs>
    </main>
  )
}

function CaseDetails({ row, onRetried }: { row: Case; onRetried: (text: string) => void }) {
  const history = useGetHistory()
  const retry = useRetryCase()
  const [problem, setProblem] = useState('')
  useEffect(() => { history.trigger({ id: row.id }) }, [])
  const entries = (history.data ?? []) as Entry[]

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const contact_email = String(new FormData(event.currentTarget).get('contact_email'))
    try {
      const { changed } = await retry.trigger({ id: row.id, contact_email }).result
      onRetried(changed ? `${row.reference} is back in line and goes out on the next run` : `${row.reference} had already moved on`)
    } catch (error) {
      setProblem(message(error))
    }
  }

  return (
    <div className="grid gap-4 p-2">
      {row.can_retry && (
        <form onSubmit={submit} className="flex flex-wrap items-end gap-3">
          <label className="min-w-64 text-sm">Email address for {row.contact_name}<Input name="contact_email" defaultValue={row.contact_email ?? ''} className="mt-1" /></label>
          <Button size="sm" type="submit" disabled={retry.loading}>Try again</Button>
          {problem && <p role="alert" className="text-sm text-red-700">{problem}</p>}
        </form>
      )}
      {history.error && <p role="alert" className="text-sm text-red-700">Could not load the history: {history.error}</p>}
      {history.data && entries.length === 0 && <p className="text-sm text-muted-foreground">Nothing recorded for this case yet.</p>}
      <ol className="grid gap-3">
        {entries.map((entry, index) => (
          <li key={index} className="flex flex-wrap gap-x-4 text-sm">
            <span className="w-36 text-muted-foreground">{when(entry.created_at)}</span>
            <span className="min-w-64 flex-1 whitespace-pre-line">
              <span className="font-medium">{entry.kind === 'message' ? `Message to ${entry.title}` : EVENT[entry.kind] ?? entry.kind}</span>{'\n'}{entry.detail}
            </span>
          </li>
        ))}
      </ol>
    </div>
  )
}

function StepRow({ step, onSaved }: { step: Step; onSaved: (text: string) => void }) {
  const save = useSaveStep()
  const [open, setOpen] = useState(false)
  const [problem, setProblem] = useState('')

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    try {
      await save.trigger({
        id: step.id, send_to: String(form.get('send_to')).trim(), subject: String(form.get('subject')),
        body: String(form.get('body')), wait_hours: Number(form.get('wait_hours')),
      }).result
      setOpen(false)
      setProblem('')
      onSaved(`${step.process}, step ${step.step_no} saved`)
    } catch (error) {
      setProblem(message(error))
    }
  }

  return (
    <li className="p-4">
      <div className="flex items-center gap-4">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium">{step.process}, step {step.step_no} <span className="font-normal text-muted-foreground">{ACTION[step.action] ?? step.action}</span></p>
          <p className="mt-1 truncate text-sm">{step.subject}</p>
        </div>
        <p className="whitespace-nowrap text-sm text-muted-foreground">{step.wait_hours > 0 ? `then wait ${step.wait_hours} h` : 'last step'}</p>
        <Button size="sm" variant="outline" aria-expanded={open} onClick={() => { setOpen(!open); setProblem('') }}>{open ? 'Close' : 'Edit'}</Button>
      </div>
      {open && (
        <form onSubmit={submit} className="mt-4 grid gap-3 md:grid-cols-2">
          <label className="text-sm">Send to<Input name="send_to" defaultValue={step.send_to} className="mt-1" /></label>
          <label className="text-sm">Wait before the next step (hours)<Input name="wait_hours" type="number" min={0} max={720} defaultValue={step.wait_hours} className="mt-1" /></label>
          <label className="text-sm md:col-span-2">Subject<Input name="subject" defaultValue={step.subject} className="mt-1" /></label>
          <label className="text-sm md:col-span-2">Message<Textarea name="body" rows={3} defaultValue={step.body} className="mt-1" /></label>
          <div className="flex items-center gap-4 md:col-span-2">
            <Button size="sm" type="submit" disabled={save.loading}>Save</Button>
            {problem && <p role="alert" className="text-sm text-red-700">{problem}</p>}
          </div>
        </form>
      )}
    </li>
  )
}
