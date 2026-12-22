// Team messaging: channels, direct messages, threads, reactions, mentions and
// pins. There is no server, so messages are kept in this browser and nobody
// else receives them; the channel list says so.
import {
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AtSign,
  FlaskConical,
  Hash,
  Lock,
  MessageSquare,
  Pencil,
  Pin,
  Plus,
  Search,
  SendHorizontal,
  Smile,
  Ticket as TicketIcon,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import { Avatar, EmptyState, type User } from "./App";
import { shake, toast } from "./ui";

// ───────────────────────── Model ─────────────────────────
type Channel = {
  id: string;
  name: string;
  topic: string;
  kind: "channel" | "dm";
  members: string[];
  isPrivate?: boolean;
};
type Message = {
  id: string;
  channelId: string;
  authorId: string;
  text: string;
  at: number;
  edited?: boolean;
  reactions: Record<string, string[]>;
  parentId?: string;
  pinned?: boolean;
  ticketId?: string;
  system?: boolean;
};
type ChatState = {
  channels: Channel[];
  messages: Message[];
  read: Record<string, Record<string, number>>;
};
type TicketRef = { id: string; title: string; status: string };

const STORE_KEY = "issudesk-chat";
const EMOJI = ["👍", "✅", "🎉", "👀", "❤️", "🙏", "😄", "🚀"];
const HOUR = 3600000;
const dmId = (a: string, b: string) => `dm:${[a, b].sort().join(":")}`;

function seed(): ChatState {
  const now = Date.now();
  let count = 0;
  const say = (
    channelId: string,
    authorId: string,
    hoursAgo: number,
    text: string,
    extra: Partial<Message> = {},
  ): Message => ({
    id: `m${++count}`,
    channelId,
    authorId,
    text,
    at: now - hoursAgo * HOUR,
    reactions: {},
    ...extra,
  });
  const everyone = ["u1", "u2", "u3", "u4", "u5", "u6"];
  const staff = ["u1", "u2", "u3", "u4", "u6"];
  const messages = [
    say("general", "u1", 50, "Welcome to the workspace chat. Use #support for ticket questions and #incidents when something is down."),
    say("general", "u4", 27, "Month-end statements run on Friday. Please keep the batch servers quiet that evening.", {
      reactions: { "👍": ["u2", "u3"] },
      pinned: true,
    }),
    say("general", "u2", 5, "Design review for the new member profile page is tomorrow at 10."),
    say("support", "u5", 30, "The fees and commission export is stuck on “Preparing download” again. TKT-0010 has the details."),
    say("support", "u2", 29.5, "Looking at it now. @Tanjim Islam can you check whether the report generator timeout was raised?", {
      reactions: { "👀": ["u1"] },
    }),
    say("support", "u1", 29, "Not yet, it is the second item on the checklist."),
    say("support", "u3", 6, "New starter still cannot reach the portal, see TKT-0009. Their role was never approved."),
    say("support", "u4", 2, "Members are reporting OTP codes arriving late on mobile banking. Is this already tracked?"),
    say("incidents", "u3", 9, "batch-02 stopped reporting. I am on call and looking into it.", { pinned: true }),
    say("incidents", "u6", 8.5, "Disk on batch-01 is above 85% as well. Might be the same job filling both."),
    say("incidents", "u3", 8, "Agreed. Clearing old exports first."),
    say(dmId("u1", "u2"), "u2", 4, "Can you review my notes on the vault reconciliation ticket before I send it for review?"),
    say(dmId("u1", "u2"), "u1", 3.5, "Yes, I will look after lunch."),
  ];
  const thread = messages.find((item) => item.text.startsWith("Members are reporting"))!;
  messages.push(
    say("support", "u1", 1.5, "Yes, TKT-0012. I am triaging it now.", { parentId: thread.id }),
    say("support", "u4", 1.2, "Thanks. I will point members to that one.", { parentId: thread.id }),
  );
  return {
    channels: [
      { id: "general", name: "general", topic: "Announcements and everyday chatter", kind: "channel", members: everyone },
      { id: "support", name: "support", topic: "Questions about open tickets", kind: "channel", members: everyone },
      { id: "incidents", name: "incidents", topic: "Live incidents and on-call handoffs", kind: "channel", members: staff, isPrivate: true },
    ],
    messages,
    read: {},
  };
}

export function useChat(userId: string) {
  const [state, setState] = useState<ChatState>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE_KEY) ?? "null");
      return saved?.channels ? saved : seed();
    } catch {
      return seed();
    }
  });
  useEffect(() => localStorage.setItem(STORE_KEY, JSON.stringify(state)), [state]);
  const mine = (channel: Channel) => channel.members.includes(userId);
  const unreadIn = (channelId: string) => {
    const seen = state.read[userId]?.[channelId] ?? 0;
    return state.messages.filter(
      (item) => item.channelId === channelId && !item.parentId && item.authorId !== userId && item.at > seen,
    ).length;
  };
  const unread = state.channels.filter(mine).reduce((sum, channel) => sum + unreadIn(channel.id), 0);
  return { state, setState, unread, unreadIn };
}
export type Chat = ReturnType<typeof useChat>;

// ───────────────────────── Text ─────────────────────────
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const timeOf = (at: number) => new Date(at).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
const dayOf = (at: number) => {
  const date = new Date(at);
  const today = new Date();
  const yesterday = new Date(Date.now() - 24 * HOUR);
  if (date.toDateString() === today.toDateString()) return "Today";
  if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
  return date.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
};
const since = (at: number) => {
  const minutes = Math.max(1, Math.round((Date.now() - at) / 60000));
  if (minutes < 60) return `${minutes}m ago`;
  if (minutes < 1440) return `${Math.round(minutes / 60)}h ago`;
  return `${Math.round(minutes / 1440)}d ago`;
};

function RichText({
  text,
  members,
  me,
  tickets,
  onOpenTicket,
}: {
  text: string;
  members: User[];
  me: User;
  tickets: TicketRef[];
  onOpenTicket: (id: string) => void;
}) {
  const pattern = useMemo(() => {
    const names = members.map((user) => `@${escape(user.name)}`).join("|");
    return new RegExp(`(TKT-\\d{4}|https?://[^\\s]+|\`[^\`]+\`${names ? `|${names}` : ""})`, "g");
  }, [members]);
  const parts = text.split(pattern);
  return (
    <>
      {parts.map((part, index) => {
        if (index % 2 === 0) return part;
        if (part.startsWith("TKT-")) {
          const ticket = tickets.find((item) => item.id === part);
          if (!ticket) return part;
          return (
            <button className="chat-ticket" key={index} onClick={() => onOpenTicket(ticket.id)} title={ticket.title}>
              <TicketIcon size={12} strokeWidth={1.75} />
              {ticket.id}
              <span>{ticket.title}</span>
              <em>{ticket.status}</em>
            </button>
          );
        }
        if (part.startsWith("http"))
          return (
            <a key={index} href={part} target="_blank" rel="noreferrer">
              {part}
            </a>
          );
        if (part.startsWith("`")) return <code key={index}>{part.slice(1, -1)}</code>;
        return (
          <span key={index} className={`mention${part === `@${me.name}` ? " me" : ""}`}>
            {part}
          </span>
        );
      })}
    </>
  );
}

// ───────────────────────── Composer ─────────────────────────
function Composer({
  placeholder,
  members,
  onSend,
}: {
  placeholder: string;
  members: User[];
  onSend: (text: string) => void;
}) {
  const [text, setText] = useState("");
  const [picker, setPicker] = useState(false);
  const [mention, setMention] = useState<{ from: number; query: string; index: number } | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const matches = mention
    ? members.filter((user) => user.name.toLowerCase().includes(mention.query.toLowerCase())).slice(0, 5)
    : [];
  useLayoutEffect(() => {
    const element = area.current;
    if (!element) return;
    element.style.height = "auto";
    element.style.height = `${Math.min(element.scrollHeight, 140)}px`;
  }, [text]);
  const track = (value: string, caret: number) => {
    const before = value.slice(0, caret);
    const found = before.match(/(^|\s)@([\w ]{0,20})$/);
    setMention(found ? { from: caret - found[2].length - 1, query: found[2], index: 0 } : null);
  };
  const pick = (user: User) => {
    if (!mention) return;
    const caret = area.current?.selectionStart ?? text.length;
    setText(`${text.slice(0, mention.from)}@${user.name} ${text.slice(caret)}`);
    setMention(null);
    area.current?.focus();
  };
  const send = (event?: FormEvent) => {
    event?.preventDefault();
    if (!text.trim()) return shake(form.current);
    onSend(text.trim());
    setText("");
    setMention(null);
    setPicker(false);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (mention && matches.length) {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        const step = event.key === "ArrowDown" ? 1 : -1;
        return setMention({ ...mention, index: (mention.index + step + matches.length) % matches.length });
      }
      if (event.key === "Enter" || event.key === "Tab") {
        event.preventDefault();
        return pick(matches[mention.index]);
      }
      if (event.key === "Escape") {
        event.stopPropagation();
        return setMention(null);
      }
    }
    if (event.key === "Enter" && !event.shiftKey) send(event);
  };
  return (
    <form className="composer" ref={form} onSubmit={send}>
      {mention && matches.length > 0 && (
        <div className="composer-pop" role="listbox" aria-label="Mention someone">
          {matches.map((user, index) => (
            <button
              type="button"
              key={user.id}
              role="option"
              aria-selected={index === mention.index}
              className={index === mention.index ? "active" : ""}
              onMouseDown={(event) => {
                event.preventDefault();
                pick(user);
              }}
            >
              <Avatar user={user} size="sm" /> {user.name}
              <span>{user.role === "Agent" ? "User" : user.role}</span>
            </button>
          ))}
        </div>
      )}
      {picker && (
        <div className="composer-pop emoji-row">
          {EMOJI.map((emoji) => (
            <button
              type="button"
              key={emoji}
              onClick={() => {
                setText(`${text}${emoji}`);
                setPicker(false);
                area.current?.focus();
              }}
            >
              {emoji}
            </button>
          ))}
        </div>
      )}
      <textarea
        ref={area}
        rows={1}
        value={text}
        placeholder={placeholder}
        aria-label={placeholder}
        onChange={(event) => {
          setText(event.target.value);
          track(event.target.value, event.target.selectionStart);
        }}
        onKeyDown={onKeyDown}
      />
      <div className="composer-bar">
        <button
          type="button"
          className="icon-button"
          aria-label="Mention someone"
          title="Mention someone"
          onClick={() => {
            const next = `${text}${text && !text.endsWith(" ") ? " " : ""}@`;
            setText(next);
            setMention({ from: next.length - 1, query: "", index: 0 });
            area.current?.focus();
          }}
        >
          <AtSign size={15} />
        </button>
        <button
          type="button"
          className="icon-button"
          aria-label="Add an emoji"
          title="Add an emoji"
          aria-expanded={picker}
          onClick={() => setPicker(!picker)}
        >
          <Smile size={15} />
        </button>
        <span className="muted-inline">Enter to send · Shift + Enter for a new line</span>
        <button className="button button-primary" aria-label="Send message" disabled={!text.trim()}>
          <SendHorizontal size={14} /> Send
        </button>
      </div>
    </form>
  );
}

// ───────────────────────── Page ─────────────────────────
export function ChatPage({
  chat,
  currentUser,
  members,
  tickets,
  query,
  onOpenTicket,
  onCreateTicket,
}: {
  chat: Chat;
  currentUser: User;
  members: User[];
  tickets: TicketRef[];
  query: string;
  onOpenTicket: (id: string) => void;
  onCreateTicket: (title: string, description: string, origin: string) => string;
}) {
  const { state, setState, unreadIn } = chat;
  const me = currentUser.id;
  const people = members.filter((user) => user.status !== "Deactivated");
  const nameOf = (id: string) => members.find((user) => user.id === id)?.name ?? "Former member";
  const userOf = (id: string) => members.find((user) => user.id === id);
  const channels = state.channels.filter((channel) => channel.kind === "channel" && channel.members.includes(me));
  const [activeId, setActiveId] = useState(channels[0]?.id ?? "general");
  const [threadId, setThreadId] = useState<string | null>(null);
  const [pinsOnly, setPinsOnly] = useState(false);
  const [reacting, setReacting] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);
  const [creating, setCreating] = useState(false);
  const [managing, setManaging] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);

  const dmWith = activeId.startsWith("dm:") ? activeId.split(":").slice(1).find((id) => id !== me) ?? me : null;
  const active: Channel | undefined = dmWith
    ? { id: activeId, name: nameOf(dmWith), topic: "Direct message", kind: "dm", members: [me, dmWith] }
    : state.channels.find((channel) => channel.id === activeId);
  const all = state.messages.filter((item) => item.channelId === activeId);
  const repliesTo = (id: string) => all.filter((item) => item.parentId === id);
  const needle = query.trim().toLowerCase();
  const visible = all
    .filter((item) => !item.parentId)
    .filter((item) => !pinsOnly || item.pinned)
    .filter((item) => !needle || item.text.toLowerCase().includes(needle))
    .sort((a, b) => a.at - b.at);
  const thread = threadId ? all.find((item) => item.id === threadId) : undefined;

  const patch = (change: (messages: Message[]) => Message[]) =>
    setState((current) => ({ ...current, messages: change(current.messages) }));
  const edit = (id: string, change: (message: Message) => Message) =>
    patch((messages) => messages.map((item) => (item.id === id ? change(item) : item)));
  const post = (text: string, parentId?: string, extra: Partial<Message> = {}) =>
    patch((messages) => [
      ...messages,
      { id: crypto.randomUUID(), channelId: activeId, authorId: me, text, at: Date.now(), reactions: {}, parentId, ...extra },
    ]);
  const react = (id: string, emoji: string) => {
    setReacting(null);
    edit(id, (item) => {
      const who = item.reactions[emoji] ?? [];
      const next = who.includes(me) ? who.filter((user) => user !== me) : [...who, me];
      const reactions = { ...item.reactions, [emoji]: next };
      if (!next.length) delete reactions[emoji];
      return { ...item, reactions };
    });
  };
  const toTicket = (message: Message) => {
    const firstLine = message.text.split("\n")[0];
    const title = firstLine.length > 80 ? `${firstLine.slice(0, 77)}…` : firstLine;
    const origin = active?.kind === "dm" ? `a direct message with ${active.name}` : `#${active?.name}`;
    const ticketId = onCreateTicket(title, `${message.text}\n\nReported by ${nameOf(message.authorId)} in ${origin}.`, origin);
    edit(message.id, (item) => ({ ...item, ticketId }));
    post(`Opened ${ticketId} from this message.`, message.id, { system: true });
    toast(`${ticketId} created from the message`);
  };

  // Opening a conversation marks it read and shows the latest message.
  useEffect(() => {
    setState((current) => ({
      ...current,
      read: { ...current.read, [me]: { ...current.read[me], [activeId]: Date.now() } },
    }));
  }, [activeId, all.length, me, setState]);
  useLayoutEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight });
  }, [activeId, visible.length]);
  useEffect(() => {
    setThreadId(null);
    setPinsOnly(false);
    setEditing(null);
  }, [activeId]);

  const renderMessage = (message: Message, previous: Message | undefined, inThread: boolean) => {
    const author = userOf(message.authorId);
    const compact =
      previous &&
      previous.authorId === message.authorId &&
      !previous.system &&
      message.at - previous.at < 5 * 60000 &&
      new Date(previous.at).toDateString() === new Date(message.at).toDateString();
    const replies = inThread ? [] : repliesTo(message.id);
    const mentioned = message.text.includes(`@${currentUser.name}`);
    const isEditing = editing?.id === message.id;
    if (message.system)
      return (
        <p className="msg-system" key={message.id}>
          <RichText text={message.text} members={members} me={currentUser} tickets={tickets} onOpenTicket={onOpenTicket} />
        </p>
      );
    return (
      <div
        key={message.id}
        className={`msg${compact ? " compact" : ""}${mentioned ? " mentioned" : ""}${message.pinned ? " pinned" : ""}`}
      >
        <div className="msg-gutter">
          {compact ? <time>{timeOf(message.at)}</time> : <Avatar user={author} size="md" />}
        </div>
        <div className="msg-body">
          {!compact && (
            <p className="msg-head">
              <b>{nameOf(message.authorId)}</b>
              <time>{timeOf(message.at)}</time>
              {message.pinned && (
                <span className="msg-flag">
                  <Pin size={11} /> Pinned
                </span>
              )}
            </p>
          )}
          {isEditing ? (
            <form
              className="msg-edit"
              onSubmit={(event) => {
                event.preventDefault();
                const next = editing.text.trim();
                if (!next) return shake(event.currentTarget);
                edit(message.id, (item) => ({ ...item, text: next, edited: next !== item.text || item.edited }));
                setEditing(null);
              }}
            >
              <textarea
                autoFocus
                rows={2}
                value={editing.text}
                aria-label="Edit message"
                onChange={(event) => setEditing({ id: message.id, text: event.target.value })}
                onKeyDown={(event) => {
                  if (event.key === "Escape") {
                    event.stopPropagation();
                    setEditing(null);
                  }
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    event.currentTarget.form?.requestSubmit();
                  }
                }}
              />
              <span>
                <button type="button" className="button" onClick={() => setEditing(null)}>
                  Cancel
                </button>
                <button className="button button-primary">Save</button>
              </span>
            </form>
          ) : (
            <p className="msg-text">
              <RichText text={message.text} members={members} me={currentUser} tickets={tickets} onOpenTicket={onOpenTicket} />
              {message.edited && <small> (edited)</small>}
            </p>
          )}
          {message.ticketId && (
            <button className="chat-ticket linked" onClick={() => onOpenTicket(message.ticketId!)}>
              <TicketIcon size={12} strokeWidth={1.75} /> Tracked in {message.ticketId}
            </button>
          )}
          {Object.keys(message.reactions).length > 0 && (
            <div className="msg-reactions">
              {Object.entries(message.reactions).map(([emoji, who]) => (
                <button
                  key={emoji}
                  className={who.includes(me) ? "mine" : ""}
                  aria-pressed={who.includes(me)}
                  title={who.map(nameOf).join(", ")}
                  onClick={() => react(message.id, emoji)}
                >
                  {emoji} <span key={who.length}>{who.length}</span>
                </button>
              ))}
            </div>
          )}
          {replies.length > 0 && (
            <button className="msg-thread" onClick={() => setThreadId(message.id)}>
              <span className="avatar-stack">
                {[...new Set(replies.map((item) => item.authorId))].slice(0, 3).map((id) => (
                  <Avatar key={id} user={userOf(id)} size="sm" />
                ))}
              </span>
              {replies.length} {replies.length === 1 ? "reply" : "replies"}
              <span>Last reply {since(replies[replies.length - 1].at)}</span>
            </button>
          )}
        </div>
        {!isEditing && (
          <div className="msg-tools" role="toolbar" aria-label="Message actions">
            {reacting === message.id ? (
              EMOJI.map((emoji) => (
                <button key={emoji} onClick={() => react(message.id, emoji)} aria-label={`React with ${emoji}`}>
                  {emoji}
                </button>
              ))
            ) : (
              <>
                <button onClick={() => react(message.id, "👍")} aria-label="React with thumbs up">
                  👍
                </button>
                <button onClick={() => react(message.id, "✅")} aria-label="React with check">
                  ✅
                </button>
                <button onClick={() => setReacting(message.id)} aria-label="More reactions" title="More reactions">
                  <Smile size={14} />
                </button>
                {!inThread && (
                  <button onClick={() => setThreadId(message.id)} aria-label="Reply in thread" title="Reply in thread">
                    <MessageSquare size={14} />
                  </button>
                )}
                {!inThread && (
                  <button
                    onClick={() => edit(message.id, (item) => ({ ...item, pinned: !item.pinned }))}
                    aria-label={message.pinned ? "Unpin" : "Pin"}
                    title={message.pinned ? "Unpin" : "Pin to this conversation"}
                  >
                    <Pin size={14} />
                  </button>
                )}
                {!message.ticketId && !inThread && (
                  <button onClick={() => toTicket(message)} aria-label="Create a ticket" title="Create a ticket from this message">
                    <TicketIcon size={14} />
                  </button>
                )}
                {message.authorId === me && (
                  <>
                    <button onClick={() => setEditing({ id: message.id, text: message.text })} aria-label="Edit" title="Edit">
                      <Pencil size={14} />
                    </button>
                    <button
                      aria-label="Delete"
                      title="Delete"
                      onClick={() => {
                        if (!window.confirm("Delete this message?")) return;
                        if (threadId === message.id) setThreadId(null);
                        patch((messages) => messages.filter((item) => item.id !== message.id && item.parentId !== message.id));
                      }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </>
                )}
              </>
            )}
          </div>
        )}
      </div>
    );
  };

  const list: ReactNode[] = [];
  visible.forEach((message, index) => {
    const previous = visible[index - 1];
    if (!previous || new Date(previous.at).toDateString() !== new Date(message.at).toDateString())
      list.push(
        <div className="msg-day" key={`day-${message.id}`}>
          <span>{dayOf(message.at)}</span>
        </div>,
      );
    list.push(renderMessage(message, previous, false));
  });
  const pinCount = all.filter((item) => item.pinned).length;
  const threadReplies = thread ? repliesTo(thread.id).sort((a, b) => a.at - b.at) : [];

  return (
    <div className={`chat-page${thread ? " with-thread" : ""}`}>
      <aside className="chat-nav">
        <div className="chat-nav-head">
          Channels
          <button className="icon-button" aria-label="New channel" title="New channel" onClick={() => setCreating(true)}>
            <Plus size={15} />
          </button>
        </div>
        {channels.map((channel) => {
          const count = unreadIn(channel.id);
          return (
            <button
              key={channel.id}
              className={`chat-link${channel.id === activeId ? " active" : ""}${count ? " unread" : ""}`}
              onClick={() => setActiveId(channel.id)}
            >
              {channel.isPrivate ? <Lock size={14} strokeWidth={1.75} /> : <Hash size={14} strokeWidth={1.75} />}
              <span>{channel.name}</span>
              {count > 0 && <b>{count}</b>}
            </button>
          );
        })}
        <div className="chat-nav-head">Direct messages</div>
        {people
          .filter((user) => user.id !== me)
          .map((user) => {
            const id = dmId(me, user.id);
            const count = unreadIn(id);
            return (
              <button
                key={user.id}
                className={`chat-link${id === activeId ? " active" : ""}${count ? " unread" : ""}`}
                onClick={() => setActiveId(id)}
              >
                <span className={`presence${user.lastActive === "Online" ? " on" : ""}`}>
                  <Avatar user={user} size="sm" />
                </span>
                <span>{user.name}</span>
                {count > 0 && <b>{count}</b>}
              </button>
            );
          })}
        <p className="chat-note">
          <FlaskConical size={13} strokeWidth={1.75} /> Messages stay in this browser. Teammates do not receive them.
        </p>
      </aside>

      <section className="chat-main">
        {active ? (
          <>
            <header className="chat-head">
              <div>
                <strong>
                  {active.kind === "dm" ? (
                    <Avatar user={userOf(dmWith!)} size="sm" />
                  ) : active.isPrivate ? (
                    <Lock size={15} strokeWidth={1.75} />
                  ) : (
                    <Hash size={15} strokeWidth={1.75} />
                  )}
                  {active.name}
                </strong>
                <span>{active.topic}</span>
              </div>
              {active.kind === "dm" ? (
                <span className="avatar-stack" title={active.members.map(nameOf).join(", ")}>
                  {active.members.map((id) => (
                    <Avatar key={id} user={userOf(id)} size="sm" />
                  ))}
                </span>
              ) : (
                <>
                  <button
                    className="chat-members"
                    onClick={() => setManaging(true)}
                    aria-label={`${active.members.length} members. View and manage members`}
                    title={active.members.map(nameOf).join(", ")}
                  >
                    <span className="avatar-stack">
                      {active.members.slice(0, 4).map((id) => (
                        <Avatar key={id} user={userOf(id)} size="sm" />
                      ))}
                    </span>
                    {active.members.length}
                  </button>
                  <button className="button" onClick={() => setManaging(true)}>
                    <UserPlus size={14} /> Invite
                  </button>
                </>
              )}
              <button
                className={`button${pinsOnly ? " active" : ""}`}
                aria-pressed={pinsOnly}
                onClick={() => setPinsOnly(!pinsOnly)}
              >
                <Pin size={14} /> Pinned <em key={pinCount}>{pinCount}</em>
              </button>
            </header>
            <div className="chat-scroll" ref={scroller}>
              {list.length ? (
                <div className="msg-list">{list}</div>
              ) : (
                <EmptyState
                  icon={MessageSquare}
                  title={needle ? "No messages match" : pinsOnly ? "Nothing pinned yet" : "No messages yet"}
                  text={
                    needle
                      ? `Nothing in this conversation mentions “${query.trim()}”.`
                      : pinsOnly
                        ? "Pin a message to keep it at hand for everyone in the conversation."
                        : `This is the start of your conversation${active.kind === "dm" ? ` with ${active.name}` : ` in #${active.name}`}.`
                  }
                />
              )}
            </div>
            <Composer
              key={activeId}
              members={people}
              placeholder={active.kind === "dm" ? `Message ${active.name}` : `Message #${active.name}`}
              onSend={(text) => post(text)}
            />
          </>
        ) : (
          <EmptyState icon={MessageSquare} title="Pick a conversation" text="Choose a channel or a person on the left." />
        )}
      </section>

      {thread && (
        <aside className="chat-thread">
          <header className="chat-head">
            <div>
              <strong>Thread</strong>
              <span>{active?.kind === "dm" ? active.name : `#${active?.name}`}</span>
            </div>
            <button className="icon-button" aria-label="Close thread" onClick={() => setThreadId(null)}>
              <X size={16} />
            </button>
          </header>
          <div className="chat-scroll">
            <div className="msg-list">
              {renderMessage(thread, undefined, true)}
              <div className="msg-day">
                <span>
                  {threadReplies.length} {threadReplies.length === 1 ? "reply" : "replies"}
                </span>
              </div>
              {threadReplies.map((reply, index) => renderMessage(reply, threadReplies[index - 1], true))}
            </div>
          </div>
          <Composer key={thread.id} members={people} placeholder="Reply in thread" onSend={(text) => post(text, thread.id)} />
        </aside>
      )}

      {creating && (
        <NewChannelModal
          taken={state.channels.map((channel) => channel.name)}
          onClose={() => setCreating(false)}
          onCreate={(name, topic, isPrivate) => {
            const id = crypto.randomUUID();
            setState((current) => ({
              ...current,
              channels: [
                ...current.channels,
                {
                  id,
                  name,
                  topic,
                  kind: "channel",
                  isPrivate,
                  members: isPrivate ? [me] : people.map((user) => user.id),
                },
              ],
            }));
            setActiveId(id);
            setCreating(false);
            toast(`#${name} created`);
            if (isPrivate) setManaging(true);
          }}
        />
      )}

      {managing && active?.kind === "channel" && (
        <MembersModal
          channel={active}
          people={people}
          me={me}
          userOf={userOf}
          onClose={() => setManaging(false)}
          onAdd={(ids) => {
            setState((current) => ({
              ...current,
              channels: current.channels.map((channel) =>
                channel.id === active.id ? { ...channel, members: [...new Set([...channel.members, ...ids])] } : channel,
              ),
            }));
            const names = ids.map(nameOf);
            const listed = names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0];
            post(`${currentUser.name} added ${listed} to #${active.name}.`, undefined, { system: true });
            toast(`${ids.length === 1 ? names[0] : `${ids.length} people`} added to #${active.name}`);
          }}
          onRemove={(id) => {
            const leaving = id === me;
            post(
              leaving ? `${currentUser.name} left #${active.name}.` : `${currentUser.name} removed ${nameOf(id)} from #${active.name}.`,
              undefined,
              { system: true },
            );
            setState((current) => ({
              ...current,
              channels: current.channels.map((channel) =>
                channel.id === active.id ? { ...channel, members: channel.members.filter((member) => member !== id) } : channel,
              ),
            }));
            if (leaving) {
              setManaging(false);
              setThreadId(null);
              setActiveId(channels.find((channel) => channel.id !== active.id)?.id ?? dmId(me, me));
              toast(`You left #${active.name}`);
            }
          }}
        />
      )}
    </div>
  );
}

function NewChannelModal({
  taken,
  onClose,
  onCreate,
}: {
  taken: string[];
  onClose: () => void;
  onCreate: (name: string, topic: string, isPrivate: boolean) => void;
}) {
  const [name, setName] = useState("");
  const [topic, setTopic] = useState("");
  const [isPrivate, setIsPrivate] = useState(false);
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  const clash = taken.includes(slug);
  return (
    <div className="modal-backdrop">
      <form
        className="invite-modal"
        onSubmit={(event) => {
          event.preventDefault();
          if (!slug || clash) return shake(event.currentTarget.querySelector("input"));
          onCreate(slug, topic.trim() || "No topic yet", isPrivate);
        }}
      >
        <header>
          <div>
            <span>MESSAGES</span>
            <h2>New channel</h2>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close">
            <X size={19} />
          </button>
        </header>
        <label>
          Name
          <input autoFocus required value={name} placeholder="release-planning" onChange={(event) => setName(event.target.value)} />
        </label>
        <label>
          Topic
          <input value={topic} placeholder="What this channel is for" onChange={(event) => setTopic(event.target.value)} />
        </label>
        <label className="check-line">
          <input type="checkbox" checked={isPrivate} onChange={(event) => setIsPrivate(event.target.checked)} />
          Private channel
          <span className="muted-inline">{isPrivate ? "Invite only. You choose who joins next" : "Everyone in the workspace joins"}</span>
        </label>
        <p className="modal-note">
          {clash ? `#${slug} already exists.` : slug ? `Will be created as #${slug}.` : "Lowercase letters, numbers and dashes."}
        </p>
        <footer>
          <button type="button" className="button" onClick={onClose}>
            Cancel
          </button>
          <button className="button button-primary">Create channel</button>
        </footer>
      </form>
    </div>
  );
}

function MembersModal({
  channel,
  people,
  me,
  userOf,
  onClose,
  onAdd,
  onRemove,
}: {
  channel: Channel;
  people: User[];
  me: string;
  userOf: (id: string) => User | undefined;
  onClose: () => void;
  onAdd: (ids: string[]) => void;
  onRemove: (id: string) => void;
}) {
  const [search, setSearch] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const needle = search.trim().toLowerCase();
  const matches = (user: User) =>
    !needle || `${user.name} ${user.email} ${user.team} ${user.role}`.toLowerCase().includes(needle);
  const inside = channel.members.map(userOf).filter((user): user is User => !!user && matches(user));
  const outside = people.filter((user) => !channel.members.includes(user.id) && matches(user));
  const toggle = (id: string) => setPicked((ids) => (ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id]));
  const lastOne = channel.members.length === 1;

  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <form
        className="invite-modal members-modal"
        onSubmit={(event) => {
          event.preventDefault();
          if (!picked.length) return;
          onAdd(picked);
          setPicked([]);
          setSearch("");
        }}
      >
        <header>
          <div>
            <span>{channel.isPrivate ? "PRIVATE CHANNEL" : "CHANNEL"}</span>
            <h2>
              {channel.isPrivate ? <Lock size={16} strokeWidth={1.75} /> : <Hash size={16} strokeWidth={1.75} />}
              {channel.name}
            </h2>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close">
            <X size={19} />
          </button>
        </header>
        <div className="members-search">
          <Search size={15} />
          <input
            autoFocus
            value={search}
            placeholder="Search people by name, team or email"
            aria-label="Search people"
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
        <div className="members-scroll">
          <h3>
            Invite people <span className="count-chip">{outside.length}</span>
          </h3>
          {outside.length ? (
            <ul className="members-list">
              {outside.map((user) => (
                <li key={user.id}>
                  <label>
                    <input type="checkbox" checked={picked.includes(user.id)} onChange={() => toggle(user.id)} />
                    <Avatar user={user} size="sm" />
                    <span>
                      <b>{user.name}</b>
                      <small>
                        {user.role} · {user.team}
                      </small>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          ) : (
            <p className="members-empty">{needle ? "Nobody outside the channel matches." : "Everyone is already in this channel."}</p>
          )}
          <h3>
            In this channel <span className="count-chip">{channel.members.length}</span>
          </h3>
          <ul className="members-list">
            {inside.map((user) => (
              <li key={user.id}>
                <div>
                  <Avatar user={user} size="sm" />
                  <span>
                    <b>
                      {user.name}
                      {user.id === me && <em>you</em>}
                    </b>
                    <small>
                      {user.role} · {user.team}
                    </small>
                  </span>
                  <button
                    type="button"
                    className="button"
                    disabled={user.id === me && lastOne}
                    title={user.id === me && lastOne ? "You are the only member. Invite someone before leaving." : undefined}
                    onClick={() => onRemove(user.id)}
                  >
                    {user.id === me ? "Leave" : "Remove"}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <p className="modal-note">
          {channel.isPrivate
            ? "Only members can see a private channel and its messages."
            : "Anyone in the workspace can be added to a public channel."}{" "}
          Messages stay in this browser. There is no server to deliver them.
        </p>
        <footer>
          <button type="button" className="button" onClick={onClose}>
            Done
          </button>
          <button className="button button-primary" disabled={!picked.length}>
            <UserPlus size={14} /> {picked.length ? `Invite ${picked.length} ${picked.length === 1 ? "person" : "people"}` : "Invite"}
          </button>
        </footer>
      </form>
    </div>
  );
}
