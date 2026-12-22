import { useMutation, usePaginatedQuery, useQuery } from "convex/react";
import { api } from "../convex/_generated/api";
import { runTask } from "./backend";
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
} from "./icons";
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
type TicketRef = { id: string; title: string; status: string };
const EMOJI = ["👍", "✅", "🎉", "👀", "❤️", "🙏", "😄", "🚀"];
const HOUR = 3600000;
const dmId = (a: string, b: string) => `dm:${[a, b].sort().join(":")}`;

export function useChat() {
  const channels = useQuery(api.chat.channels, {}) ?? [];
  const unreadIn = (id: string) => channels.find(channel => channel.id === id)?.unread ?? 0;
  return { channels, unreadIn, unread: channels.reduce((sum, channel) => sum + channel.unread, 0) };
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
  onCreateTicket: (title: string, description: string, origin: string) => Promise<string>;
}) {
  const { channels: conversations, unreadIn } = chat;
  const send = useMutation(api.chat.send);
  const change = useMutation(api.chat.change);
  const read = useMutation(api.chat.markRead);
  const createChannel = useMutation(api.chat.create);
  const openDm = useMutation(api.chat.openDm);
  const changeMembers = useMutation(api.chat.members);
  const me = currentUser.id;
  const people = members.filter((user) => user.status === "Active");
  const nameOf = (id: string) => members.find((user) => user.id === id)?.name ?? "Former member";
  const userOf = (id: string) => members.find((user) => user.id === id);
  const channels = conversations.filter((channel) => channel.kind === "channel");
  const [selectedId, setActiveId] = useState("");
  const activeId = conversations.some(channel => channel.id === selectedId) ? selectedId : channels[0]?.id ?? "";
  const [threadId, setThreadId] = useState<string | null>(null);
  const [pinsOnly, setPinsOnly] = useState(false);
  const [reacting, setReacting] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);
  const [creating, setCreating] = useState(false);
  const [managing, setManaging] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);

  const dmWith = activeId.startsWith("dm:") ? activeId.split(":").slice(1).find((id) => id !== me) ?? me : null;
  const active: Channel | undefined = conversations.find(channel => channel.id === activeId);
  const feed = usePaginatedQuery(api.chat.messages, active ? { channelId: activeId } : "skip", { initialNumItems: 75 });
  const all: Message[] = feed.results.map(item => ({
    ...item,
    reactions: Object.fromEntries(Object.entries(item.reactions).map(([key, people]) => [
      String.fromCodePoint(...key.split("-").map(part => Number.parseInt(part, 16))), people,
    ])),
  }));
  // Membership and message reads can update in the same subscription tick.
  const newest = all[0]?.at;
  const repliesTo = (id: string) => all.filter((item) => item.parentId === id);
  const needle = query.trim().toLowerCase();
  const visible = all
    .filter((item) => !item.parentId)
    .filter((item) => !pinsOnly || item.pinned)
    .filter((item) => !needle || item.text.toLowerCase().includes(needle))
    .sort((a, b) => a.at - b.at);
  const thread = threadId ? all.find((item) => item.id === threadId) : undefined;

  const post = (text: string, parentId?: string) => {
    if (active) runTask(send({ channelId: activeId, text, parentId }));
  };
  const react = (id: string, emoji: string) => {
    setReacting(null);
    runTask(change({ id, operation: "react", value: emoji }));
  };
  const toTicket = (message: Message) => {
    const firstLine = message.text.split("\n")[0];
    const title = firstLine.length > 80 ? `${firstLine.slice(0, 77)}…` : firstLine;
    const origin = dmWith ? `a direct message with ${nameOf(dmWith)}` : `#${active?.name}`;
    runTask(onCreateTicket(title, `${message.text}\n\nReported by ${nameOf(message.authorId)} in ${origin}.`, message.id)
      .then(id => toast(`${id} created from the message`)));
  };
  useEffect(() => {
    if (activeId && newest !== undefined) runTask(read({ channelId: activeId, through: newest }));
  }, [activeId, newest, read]);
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
                runTask(change({ id: message.id, operation: "edit", value: next }));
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
                    onClick={() => runTask(change({ id: message.id, operation: "pin" }))}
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
                        runTask(change({ id: message.id, operation: "delete" }));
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
                onClick={() => runTask(openDm({ otherId: user.id }).then(setActiveId))}
              >
                <span className={`presence${user.lastActive === "Online" ? " on" : ""}`}>
                  <Avatar user={user} size="sm" />
                </span>
                <span>{user.name}</span>
                {count > 0 && <b>{count}</b>}
              </button>
            );
          })}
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
                  {dmWith ? nameOf(dmWith) : active.name}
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
              {feed.status === "CanLoadMore" && <button className="button" onClick={() => feed.loadMore(75)}>Load older messages</button>}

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
                        : `This is the start of your conversation${active.kind === "dm" ? ` with ${dmWith ? nameOf(dmWith) : active.name}` : ` in #${dmWith ? nameOf(dmWith) : active.name}`}.`
                  }
                />
              )}
            </div>
            <Composer
              key={activeId}
              members={people}
              placeholder={active.kind === "dm" ? `Message ${dmWith ? nameOf(dmWith) : active.name}` : `Message #${dmWith ? nameOf(dmWith) : active.name}`}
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
          taken={conversations.map((channel) => channel.name)}
          onClose={() => setCreating(false)}
          onCreate={(name, topic, isPrivate) => runTask(createChannel({ name, topic, isPrivate }).then(id => {
            setActiveId(id);
            setCreating(false);
            toast(`#${name} created`);
            if (isPrivate) setManaging(true);
          }))}
        />
      )}

      {managing && active?.kind === "channel" && (
        <MembersModal
          channel={active}
          people={people}
          me={me}
          userOf={userOf}
          onClose={() => setManaging(false)}
          onAdd={(ids) => runTask(changeMembers({ channelId: active.id, ids, remove: false }))}
          onRemove={(id) => runTask(changeMembers({ channelId: active.id, ids: [id], remove: true }).then(() => {
            if (id === me) {
              setManaging(false);
              setThreadId(null);
              setActiveId("");
            }
          }))}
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
            : "Anyone in the workspace can be added to a public channel."}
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
