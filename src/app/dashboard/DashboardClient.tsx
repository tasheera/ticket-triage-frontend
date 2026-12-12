"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
    ArrowDownWideNarrow,
    ArrowUpRight,
    Check,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    Circle,
    CircleAlert,
    Clock3,
    Flag,
    Inbox,
    LogOut,
    Search,
    SlidersHorizontal,
    X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { redirectToSignIn } from "@/lib/client/session";
import { priorityColors, statusColors } from "@/lib/ticketStyles";
import { Ticket, PagedResponse } from "@/types/ticket";
import { Input } from "@/components/ui/input";

type DashboardClientProps = {
    initialData: PagedResponse<Ticket> | null;
};

type TicketQuery = {
    statusFilter: string;
    priorityFilter: string;
    categoryFilter: string;
    page: number;
};

const PAGE_SIZE = 20;
const DEFAULT_QUERY: TicketQuery = {
    statusFilter: "",
    priorityFilter: "",
    categoryFilter: "",
    page: 1,
};

const QUEUES = [
    { value: "", label: "All tickets", icon: Inbox },
    { value: "Open", label: "Open", icon: Circle },
    { value: "InProgress", label: "In progress", icon: Clock3 },
    { value: "Resolved", label: "Resolved", icon: Check },
];


function Priority({ value }: { value: string | null }) {
    const priority = value ?? "Unclassified";
    const Icon = priority === "Urgent" ? CircleAlert : Flag;

    return (
        <span className={cn(
            "inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium",
            priorityColors[priority] ?? priorityColors.Unclassified,
        )}>
            <Icon aria-hidden="true" className="size-3.5 shrink-0" />
            {priority}
        </span>
    );
}

function Status({ value }: { value: string }) {
    const Icon = value === "Resolved" ? Check : value === "InProgress" ? Clock3 : Circle;

    return (
        <span className={cn(
            "inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium",
            statusColors[value] ?? statusColors.Open,
        )}>
            <Icon aria-hidden="true" className="hidden size-3 shrink-0 sm:block" />
            {value === "InProgress" ? "In progress" : value}
        </span>
    );
}

function getPageNumbers(currentPage: number, totalPages: number): (number | "…")[] {
    if (totalPages <= 5) return Array.from({ length: totalPages }, (_, i) => i + 1);

    const visible = new Set([1, totalPages, currentPage - 1, currentPage, currentPage + 1]);
    if (currentPage <= 3) [2, 3, 4].forEach(page => visible.add(page));
    if (currentPage >= totalPages - 2) [totalPages - 3, totalPages - 2, totalPages - 1].forEach(page => visible.add(page));

    const pages = [...visible].filter(page => page >= 1 && page <= totalPages).sort((a, b) => a - b);
    const result: (number | "…")[] = [];
    pages.forEach((page, index) => {
        if (index > 0 && page - pages[index - 1] > 1) result.push("…");
        result.push(page);
    });
    return result;
}

export default function DashboardClient({ initialData }: DashboardClientProps) {
    const router = useRouter();
    const [query, setQuery] = useState<TicketQuery>(DEFAULT_QUERY);

    const [searchInput, setSearchInput] = useState("");
    const [search, setSearch] = useState("");
    const [data, setData] = useState<PagedResponse<Ticket> | null>(initialData);
    const [isLoading, setIsLoading] = useState(!initialData);
    const [error, setError] = useState<string | null>(null);
    const [isLoggingOut, setIsLoggingOut] = useState(false);
    const isFirstRender = useRef(true);
    const inboxRef = useRef<HTMLElement>(null);

    useEffect(() => {
        const nextSearch = searchInput.trim();

        if (nextSearch === search) return;

        const timeout = window.setTimeout(() => {
            setIsLoading(true);
            setError(null);
            setSearch(nextSearch);
            setQuery(previous => ({ ...previous, page: 1 }));
        }, 300);

        return () => window.clearTimeout(timeout);
    }, [searchInput, search]);

    useEffect(() => {
        if (isFirstRender.current) {
            isFirstRender.current = false;
            if (initialData) return;
        }

        const controller = new AbortController();

        async function fetchTickets() {
            try {
                const params = new URLSearchParams({
                    page: String(query.page),
                    pageSize: String(PAGE_SIZE),
                });
                if (query.statusFilter) params.set("status", query.statusFilter);
                if (query.priorityFilter) params.set("priority", query.priorityFilter);
                if (query.categoryFilter) params.set("category", query.categoryFilter);
                if (search) params.set("q", search);

                const response = await fetch(`/api/tickets?${params}`, { signal: controller.signal });
                if (response.status === 401) {
                    await redirectToSignIn();
                    return;
                }
                if (!response.ok) {
                    setError("Failed to load tickets. Please try again.");
                    return;
                }

                const result: PagedResponse<Ticket> = await response.json();
                if (!controller.signal.aborted) setData(result);
            } catch {
                if (!controller.signal.aborted) {
                    setError("Could not reach the server. Please try again.");
                }
            } finally {
                if (!controller.signal.aborted) setIsLoading(false);
            }
        }

        void fetchTickets();
        return () => controller.abort();
    }, [query, search, initialData, router]);

    function updateQuery(changes: Partial<TicketQuery>) {
        setIsLoading(true);
        setError(null);
        setQuery(previous => ({ ...previous, page: 1, ...changes }));
    }

    function changePage(page: number) {
        updateQuery({ page });
        inboxRef.current?.scrollIntoView({ block: "start" });
    }

    async function handleLogout() {
        setIsLoggingOut(true);
        try {
            const response = await fetch("/api/auth/logout", { method: "POST" });
            if (!response.ok) throw new Error("Could not sign out. Please try again.");
            router.push("/login");
        } catch {
            setError("Could not sign out. Please try again.");
            setIsLoggingOut(false);
        }
    }

    const tickets = data?.items ?? [];
    const totalCount = data?.totalCount ?? 0;
    const totalPages = Math.max(1, data?.totalPages ?? 1);
    const hasFilters = Boolean(query.statusFilter || query.priorityFilter || query.categoryFilter);
    const hasSearch = search.length > 0;
    const showApproximateNotice =
        hasSearch &&
        searchInput.trim() === search &&
        !isLoading &&
        !error &&
        tickets.length > 0 &&
        data?.searchMode === "approximate";
    const firstItem = totalCount === 0 ? 0 : (query.page - 1) * PAGE_SIZE + 1;
    const lastItem = Math.min(query.page * PAGE_SIZE, totalCount);
    const selectClassName = "h-9 w-full appearance-none rounded-lg border border-slate-200 bg-white pl-3 pr-8 text-sm text-slate-700 transition-colors hover:border-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2";

    return (
        <main className="min-h-screen bg-slate-50/70 text-slate-900">
            <header className="border-b border-slate-200/80 bg-white">
                <div className="mx-auto flex h-17 max-w-7xl items-center justify-between gap-3 px-4 sm:px-8 lg:px-10">
                    <Link href="/" className="flex items-center gap-2.5 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500">
                        <span className="flex size-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
                            <Inbox aria-hidden="true" className="size-4.5" />
                        </span>
                        <span className="text-sm font-semibold tracking-tight">AI Ticket Triage</span>
                    </Link>
                    <div className="flex items-center gap-4">
                        <span className="hidden border-r border-slate-200 pr-4 text-xs text-slate-500 sm:block">Agent workspace</span>
                        <Button variant="ghost" onClick={handleLogout} disabled={isLoggingOut} className="text-slate-600">
                            <LogOut aria-hidden="true" />
                            {isLoggingOut ? "Signing out…" : "Sign out"}
                        </Button>
                    </div>
                </div>
            </header>

            <div className="mx-auto max-w-7xl px-4 py-7 sm:px-8 sm:py-10 lg:px-10">
                <div className="mb-7 sm:mb-8">
                    <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Support inbox</h1>
                    <p className="mt-2 max-w-md text-sm leading-6 text-slate-500">Review, prioritize, and resolve customer requests.</p>
                </div>

                <section ref={inboxRef} aria-label="Support tickets" aria-busy={isLoading} className="scroll-mt-5 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm shadow-slate-200/40">
                    <nav aria-label="Ticket status" className="flex overflow-x-auto border-b border-slate-200 px-2 sm:px-5">
                        {QUEUES.map(({ value, label, icon: Icon }) => (
                            <button
                                key={value}
                                type="button"
                                aria-pressed={query.statusFilter === value}
                                onClick={() => { if (query.statusFilter !== value) updateQuery({ statusFilter: value }); }}
                                className={cn(
                                    "relative flex shrink-0 items-center gap-2 px-3 py-4 text-[13px] font-medium transition-colors focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500 max-[360px]:flex-1 max-[360px]:justify-center max-[360px]:px-1 max-[360px]:text-[11px] max-[360px]:whitespace-nowrap sm:px-4 sm:text-sm",
                                    query.statusFilter === value
                                        ? "text-indigo-700 after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:rounded-t-full after:bg-indigo-600"
                                        : "text-slate-500 hover:bg-slate-50 hover:text-slate-800",
                                )}
                            >
                                <Icon aria-hidden="true" className="hidden size-4 sm:block" />
                                {label}
                            </button>
                        ))}
                    </nav>

                    <div className="border-b border-slate-100 px-4 py-4 sm:px-6">
                        <label
                            htmlFor="ticket-search"
                            className="mb-2 block text-sm font-medium text-slate-700"
                        >
                            Search tickets
                        </label>

                        <div className="flex items-center gap-2">
                            <div className="relative min-w-0 flex-1">
                                <Search
                                    aria-hidden="true"
                                    className="pointer-events-none absolute left-3 top-1/2 z-10 size-4 -translate-y-1/2 text-slate-400"
                                />

                                <Input
                                    id="ticket-search"
                                    type="search"
                                    value={searchInput}
                                    onChange={event => setSearchInput(event.target.value)}
                                    maxLength={200}
                                    placeholder="Subject, description, or #123"
                                    className="h-10 border-slate-200 bg-white pl-9"
                                />
                            </div>

                            {searchInput && (
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    aria-label="Clear search"
                                    onClick={() => setSearchInput("")}
                                >
                                    <X aria-hidden="true" />
                                </Button>
                            )}
                        </div>
                    </div>



                    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-b border-slate-100 px-4 py-4 sm:px-6">
                        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:gap-3">
                            <SlidersHorizontal aria-hidden="true" className="hidden size-4 text-slate-400 sm:block" />
                            <div className="relative min-w-0 flex-1 max-[360px]:basis-full sm:w-40 sm:flex-none">
                                <select aria-label="Filter by priority" value={query.priorityFilter} onChange={event => updateQuery({ priorityFilter: event.target.value })} className={selectClassName}>
                                    <option value="">All priorities</option>
                                    <option value="Urgent">Urgent</option>
                                    <option value="High">High</option>
                                    <option value="Medium">Medium</option>
                                    <option value="Low">Low</option>
                                </select>
                                <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-2.5 top-3 size-3.5 text-slate-400" />
                            </div>
                            <div className="relative min-w-0 flex-1 max-[360px]:basis-full sm:w-44 sm:flex-none">
                                <select aria-label="Filter by category" value={query.categoryFilter} onChange={event => updateQuery({ categoryFilter: event.target.value })} className={selectClassName}>
                                    <option value="">All categories</option>
                                    <option value="Technical">Technical</option>
                                    <option value="Billing">Billing</option>
                                    <option value="Account">Account</option>
                                    <option value="General">General</option>
                                </select>
                                <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-2.5 top-3 size-3.5 text-slate-400" />
                            </div>
                            {hasFilters && (
                                <Button variant="ghost" onClick={() => updateQuery(DEFAULT_QUERY)} className="h-9 text-xs text-slate-500 max-sm:basis-full max-sm:justify-start">
                                    <X aria-hidden="true" className="size-3.5" />
                                    Clear filters
                                </Button>
                            )}
                        </div>
                        <span className="hidden items-center gap-1.5 text-xs text-slate-500 lg:inline-flex">
                            <ArrowDownWideNarrow aria-hidden="true" className="size-3.5" />
                            {hasSearch ? "Most relevant first" : "Newest first"}
                        </span>
                    </div>

                    {showApproximateNotice && (
                        <div
                            role="status"
                            className="flex items-start gap-2 border-b border-indigo-100 bg-indigo-50 px-4 py-3 text-sm text-indigo-800 sm:px-6"
                        >
                            <Search
                                aria-hidden="true"
                                className="mt-0.5 size-4 shrink-0"
                            />
                            <p>
                                Showing approximate matches for{" "}
                                <span className="font-medium">{search}</span>.
                            </p>
                        </div>
                    )}

                    {error ? (
                        <div role="alert" className="flex min-h-64 flex-col items-center justify-center gap-3 px-6 text-center">
                            <CircleAlert aria-hidden="true" className="size-7 text-red-500" />
                            <p className="text-sm text-slate-600">{error}</p>
                            <Button variant="outline" onClick={() => updateQuery({ page: query.page })}>Try again</Button>
                        </div>
                    ) : !isLoading && tickets.length === 0 ? (
                        <div className="flex min-h-80 flex-col items-center justify-center px-6 text-center">
                            <span className="mb-4 rounded-2xl bg-slate-100 p-4 text-slate-400"><Inbox aria-hidden="true" className="size-7" /></span>
                            <h2 className="text-base font-semibold">{hasSearch || hasFilters ? "No matching tickets" : "Your inbox is clear"}</h2>
                            <p className="mt-2 max-w-xs text-sm leading-6 text-slate-500">{hasSearch ? "Try different words or a ticket ID, or clear your search." : hasFilters ? "Try a different priority or category, or clear your filters." : "New customer requests will appear here, ready for your team to review."}</p>
                            {hasFilters && <Button variant="outline" className="mt-5" onClick={() => updateQuery(DEFAULT_QUERY)}>Clear filters</Button>}
                        </div>
                    ) : (
                        <Table className="table-fixed">
                            <TableHeader className="bg-slate-50/80">
                                <TableRow className="hover:bg-transparent">
                                    <TableHead className="h-11 pl-4 text-xs font-medium text-slate-500 sm:pl-6">Ticket</TableHead>
                                    <TableHead className="h-11 w-22 text-xs font-medium text-slate-500 max-[360px]:hidden sm:w-30">Priority</TableHead>
                                    <TableHead className="h-11 w-27 pr-4 text-xs font-medium text-slate-500 sm:w-36 sm:pr-2">Status</TableHead>
                                    <TableHead className="hidden h-11 w-32 text-xs font-medium text-slate-500 md:table-cell">Category</TableHead>
                                    <TableHead className="hidden h-11 w-38 pr-6 text-xs font-medium text-slate-500 lg:table-cell">Submitted</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {isLoading ? Array.from({ length: data?.items.length || 6 }, (_, index) => (
                                    <TableRow key={index} aria-hidden="true" className="border-slate-100">
                                        <TableCell className="py-5 pl-4 sm:pl-6"><div className="h-3.5 w-3/4 animate-pulse rounded bg-slate-100" /><div className="mt-3 h-3 w-1/2 animate-pulse rounded bg-slate-100" /></TableCell>
                                        <TableCell className="max-[360px]:hidden"><div className="h-5 w-14 animate-pulse rounded bg-slate-100" /></TableCell>
                                        <TableCell><div className="h-5 w-18 animate-pulse rounded bg-slate-100" /></TableCell>
                                        <TableCell className="hidden md:table-cell"><div className="h-3 w-18 animate-pulse rounded bg-slate-100" /></TableCell>
                                        <TableCell className="hidden lg:table-cell"><div className="h-3 w-24 animate-pulse rounded bg-slate-100" /></TableCell>
                                    </TableRow>
                                )) : tickets.map(ticket => (
                                    <TableRow key={ticket.id} className="group relative border-slate-100 transition-colors hover:bg-slate-50/80">
                                        <TableCell className="whitespace-normal py-4 pl-4 sm:pl-6">
                                            <Link href={`/dashboard/${ticket.id}`} className="text-sm font-medium leading-5 text-slate-800 outline-none after:absolute after:inset-0 after:z-10 focus-visible:after:rounded focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-indigo-500 group-hover:text-indigo-700">
                                                <span className="line-clamp-2 wrap-anywhere sm:line-clamp-1">{ticket.subject}</span>
                                            </Link>
                                            <div className="mt-1.5 flex min-w-0 items-center gap-1.5 text-xs text-slate-500">
                                                <span className="shrink-0 text-slate-500">#{ticket.id}</span>
                                                <span aria-hidden="true" className="text-slate-300">·</span>
                                                <span className="truncate">{ticket.customerName}</span>
                                            </div>
                                            <div className="mt-2 hidden max-[360px]:block"><Priority value={ticket.priority} /></div>
                                        </TableCell>
                                        <TableCell className="px-0 max-[360px]:hidden sm:px-2"><Priority value={ticket.priority} /></TableCell>
                                        <TableCell className="pr-4 sm:pr-2"><Status value={ticket.status} /></TableCell>
                                        <TableCell className="hidden text-xs text-slate-500 md:table-cell"><span className="block truncate">{ticket.category ?? "Unclassified"}</span></TableCell>
                                        <TableCell className="hidden pr-6 text-xs text-slate-500 lg:table-cell">
                                            <div className="flex items-center justify-between gap-2">
                                                <time dateTime={ticket.createdAt}>{new Date(ticket.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</time>
                                                <ArrowUpRight aria-hidden="true" className="size-3.5 text-slate-300 transition-colors group-hover:text-indigo-600" />
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    )}

                    <footer className="flex min-h-19 flex-col items-center justify-between gap-4 border-t border-slate-200 px-4 py-4 sm:flex-row sm:px-6">
                        <p role="status" className="text-xs text-slate-500">
                            {isLoading ? "Loading tickets…" : error ? "Tickets unavailable" : totalCount === 0 ? "No tickets to show" : <>Showing <span className="font-medium text-slate-700">{firstItem}–{lastItem}</span> of <span className="font-medium text-slate-700">{totalCount}</span> tickets</>}
                        </p>
                        {totalPages > 1 && !error && (
                            <nav aria-label="Ticket pages" className="flex items-center gap-1">
                                <Button variant="ghost" size="icon-sm" aria-label="Previous page" onClick={() => changePage(query.page - 1)} disabled={isLoading || query.page === 1} className="text-slate-500"><ChevronLeft aria-hidden="true" /></Button>
                                <span className="px-2 text-xs text-slate-500 sm:hidden">Page {query.page} of {totalPages}</span>
                                <div className="hidden items-center gap-1 sm:flex">
                                    {getPageNumbers(query.page, totalPages).map((page, index) => page === "…" ? (
                                        <span key={`gap-${index}`} className="px-1 text-xs text-slate-500">…</span>
                                    ) : (
                                        <Button key={page} variant="ghost" size="icon-sm" aria-label={`Page ${page}`} aria-current={page === query.page ? "page" : undefined} onClick={() => changePage(page)} disabled={isLoading} className={cn("text-xs text-slate-500", page === query.page && "bg-indigo-50 font-semibold text-indigo-700 hover:bg-indigo-100")}>{page}</Button>
                                    ))}
                                </div>
                                <Button variant="ghost" size="icon-sm" aria-label="Next page" onClick={() => changePage(query.page + 1)} disabled={isLoading || query.page >= totalPages} className="text-slate-500"><ChevronRight aria-hidden="true" /></Button>
                            </nav>
                        )}
                    </footer>
                </section>
                <p className="mt-4 flex items-center justify-center gap-1.5 text-center text-xs leading-5 text-slate-500">
                    <Inbox aria-hidden="true" className="size-3.5 shrink-0" />
                    Open a ticket to view its details and AI classification.
                </p>
            </div>
        </main>
    );
}
