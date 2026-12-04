import React, { useState, useEffect, useLayoutEffect, useRef, useMemo } from "react";
import { X, Send, MessageCircle, Paperclip, Loader2, File as FileIcon, Download, MoreHorizontal, Trash2, EyeOff, Maximize2, Minimize2, ArrowLeft, ArrowDown, UploadCloud, Mic, Phone, Video, Bell, BellOff, Smile, Search, Check } from "lucide-react";
import {
  Friendship,
  DirectMessage,
  fetchDirectMessages,
  sendDirectMessage,
  subscribeToDirectMessages,
  uploadChatFile,
  markMessagesAsRead,
  deleteDirectMessage,
  hideDirectMessage,
  fetchUserProfiles,
  UserProfileData,
  fetchFriendsConversationMeta,
  FriendConversationMeta,
  formatMessageSnippet,
  sendTypingStatus,
  subscribeToTypingStatus
} from "../../lib/supabase";
import {
  getNotificationPermission,
  requestNotificationPermission,
  isTabInactive,
  pushMessageNotification,
  playNotificationChime,
  isNotificationsMuted,
  setNotificationsMuted,
} from "../../lib/desktopNotifications";
import { registerPushNotifications, unregisterPushNotifications, isPushSupported } from "../../lib/pushNotifications";
import ChatMessageContent from "./ChatMessageContent";
import LinkPreviewCard from "./LinkPreviewCard";
import VoiceMessagePlayer from "./VoiceMessagePlayer";
import { extractUrls } from "../utils/linkPreview";
import { extractFilesFromClipboard } from "../utils/clipboardHelper";

function formatChatTime(isoString?: string | null): string {
  if (!isoString) return "";
  const date = new Date(isoString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMins / 60);

  if (diffMins < 1) return "Just now";
  if (diffMins < 60) return `${diffMins}m`;
  if (diffHours < 24 && date.getDate() === now.getDate()) {
    return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  }
  if (diffHours < 48) return "Yesterday";
  return date.toLocaleDateString([], { month: "short", day: "numeric" });
}

function formatMessageTime(isoString?: string | null): string {
  if (!isoString) return "";
  try {
    const d = new Date(isoString);
    return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  } catch {
    return "";
  }
}

function getMessageDateKey(isoString?: string | null): string {
  if (!isoString) return "";
  try {
    const d = new Date(isoString);
    return d.toDateString();
  } catch {
    return "";
  }
}

function formatMessageDateDivider(isoString?: string | null): string {
  if (!isoString) return "";
  try {
    const d = new Date(isoString);
    const now = new Date();
    if (d.toDateString() === now.toDateString()) return "Today";
    const yesterday = new Date();
    yesterday.setDate(now.getDate() - 1);
    if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
    return d.toLocaleDateString([], {
      month: "short",
      day: "numeric",
      year: d.getFullYear() !== now.getFullYear() ? "numeric" : undefined,
    });
  } catch {
    return "";
  }
}

interface EmojiCategory {
  id: string;
  name: string;
  icon: string;
  emojis: string[];
}

const EMOJI_CATEGORIES: EmojiCategory[] = [
  {
    id: "smileys",
    name: "Smileys & Emotion",
    icon: "😀",
    emojis: [
      "😀", "😃", "😄", "😁", "😆", "😅", "😂", "🤣", "🥲", "🥹", "☺️", "😊", "😇", "🙂", "🙃", "😉",
      "😌", "😍", "🥰", "😘", "😗", "😙", "😚", "😋", "😛", "😝", "😜", "🤪", "🤨", "🧐", "🤓", "😎",
      "🥸", "🤩", "🥳", "😏", "😒", "😞", "😔", "😟", "😕", "🙁", "☹️", "😣", "😖", "😫", "😩", "🥺",
      "😢", "😭", "😮‍💨", "😤", "😠", "😡", "🤬", "🤯", "😳", "🥵", "🥶", "😱", "😨", "😰", "😥", "😓",
      "🫣", "🤗", "🫡", "🤔", "🫢", "🤫", "🤥", "😶", "😐", "😑", "😬", "🫨", "🫠", "🙄", "😯", "😦",
      "😧", "😮", "😲", "🥱", "😴", "🤤", "😪", "😵", "😵‍💫", "🤐", "🥴", "🤢", "🤮", "🤧", "😷", "🤒",
      "🤕", "🤑", "🤠", "😈", "👿", "💀", "☠️", "🤡", "💩", "👻", "👽", "🤖", "🎃"
    ],
  },
  {
    id: "gestures",
    name: "People & Gestures",
    icon: "👋",
    emojis: [
      "👋", "🤚", "🖐️", "✋", "🖖", "🫱", "🫲", "🫸", "🫷", "🫳", "🫴", "👌", "🤌", "🤏", "✌️", "🤞",
      "🫰", "🤟", "🤘", "🤙", "👈", "👉", "👆", "🖕", "👇", "☝️", "🫵", "👍", "👎", "✊", "👊", "🤛",
      "🤜", "👏", "🙌", "🫶", "👐", "🤲", "🤝", "🙏", "✍️", "💅", "🤳", "💪", "🦾", "🦿", "🦵", "🦶",
      "👂", "🦻", "👃", "🫀", "🫁", "🧠", "👀", "👁️", "👅", "👄", "🫦"
    ],
  },
  {
    id: "hearts",
    name: "Hearts & Love",
    icon: "❤️",
    emojis: [
      "❤️", "🧡", "💛", "💚", "💙", "💜", "🖤", "🤍", "🤎", "💔", "❤️‍🔥", "❤️‍🩹", "❣️", "💕", "💞", "💓",
      "💗", "💖", "💘", "💝", "💟", "💌", "💋", "💐", "🌹", "🥀", "🌺", "🌸", "🌷", "🪷"
    ],
  },
  {
    id: "popular",
    name: "Celebration & Sparks",
    icon: "🔥",
    emojis: [
      "🔥", "✨", "💯", "🎉", "🎊", "🎈", "🎁", "🏆", "🥇", "🥈", "🥉", "🏅", "🎖️", "🌟", "⭐", "💫",
      "💥", "⚡", "☀️", "🌙", "🌈", "🌸", "🍀", "💎", "💰", "💵", "💸", "💳", "👑", "🔮", "🪄", "🎯",
      "🎲", "🎮", "🕹️", "🚀", "🛸", "🚁", "✈️", "🚗", "🏎️", "🏍️", "🛵", "🚲"
    ],
  },
  {
    id: "food",
    name: "Food & Drinks",
    icon: "🍕",
    emojis: [
      "🍕", "🍔", "🍟", "🌭", "🍿", "🧈", "🥓", "🍳", "🥞", "🧇", "🧀", "🥗", "🥪", "🌮", "🌯", "🫔",
      "🍱", "🍙", "🍚", "🍜", "🍝", "🍠", "🍢", "🍣", "🍤", "🍥", "🥮", "🍦", "🍧", "🍨", "🍩", "🍪",
      "🎂", "🍰", "🧁", "🍫", "🍬", "🍭", "☕", "🫖", "🍵", "🥤", "🧃", "🧋", "🍺", "🍻", "🥂", "🍷"
    ],
  },
  {
    id: "symbols",
    name: "Symbols & Objects",
    icon: "💡",
    emojis: [
      "💡", "🔔", "🔕", "📢", "📣", "⏰", "⏳", "⌛", "🔑", "🗝️", "🔒", "🔓", "🛡️", "✉️", "📧", "📦",
      "📬", "📝", "📄", "📁", "📂", "📅", "📆", "📊", "📈", "📉", "📌", "📍", "📎", "📏", "📐", "✂️",
      "🔍", "🔎", "📱", "💻", "⌨️", "🖥️", "📷", "📸", "📹", "🎥", "🔋", "🔌", "⚙️", "🔧", "🔨"
    ],
  },
];

const QUICK_EMOJIS = [
  "😂", "❤️", "👍", "🔥", "🎉", "😍", "🙏", "😭", "✨", "💯", "👏", "😮", "🥳", "😎", "🥺", "🚀", "💀", "😴", "🤣", "💖"
];

const EMOJI_KEYWORD_MAP: Record<string, string[]> = {
  laugh: ["😂", "🤣", "😆", "😅", "😹"],
  lol: ["😂", "🤣", "😆"],
  smile: ["😀", "😃", "😄", "😁", "😊", "😇", "🙂", "😉", "🥰", "😍"],
  happy: ["😀", "😃", "😄", "😁", "😊", "🥳", "✨"],
  heart: ["❤️", "🧡", "💛", "💚", "💙", "💜", "🖤", "🤍", "🤎", "💔", "💕", "💞", "💓", "💗", "💖", "💘"],
  love: ["❤️", "🥰", "😍", "😘", "💖", "💕", "💓", "💗", "💘", "💌"],
  fire: ["🔥", "💥"],
  thumb: ["👍", "👎"],
  yes: ["👍", "✅", "👌"],
  no: ["👎", "❌", "🚫"],
  ok: ["👌", "👍"],
  cool: ["😎", "🕶️"],
  cry: ["😢", "😭", "🥺", "😿", "💧"],
  sad: ["😢", "😭", "😞", "😔", "😟", "😕", "🙁", "☹️", "🥺"],
  party: ["🎉", "🥳", "🎊", "🎈", "🍾", "🥂"],
  celebrate: ["🎉", "🥳", "🎊", "🍾", "🏆"],
  clap: ["👏", "🙌"],
  pray: ["🙏", "🤲"],
  thanks: ["🙏", "🙌", "💖"],
  star: ["⭐", "🌟", "✨", "💫"],
  magic: ["✨", "🪄", "🔮"],
  money: ["💰", "💵", "💸", "💳", "🤑"],
  sleep: ["😴", "🥱", "💤", "🤤"],
  angry: ["😠", "😡", "🤬", "😤"],
  food: ["🍕", "🍔", "🍟", "🌭", "🍿", "🥗", "🍣", "🍦", "🍩", "🍰", "🍫", "☕", "🍺"],
  cat: ["🐱", "😸", "😹", "😻"],
  dog: ["🐶", "🐕", "🦮"],
  rocket: ["🚀", "🛸"],
  skull: ["💀", "☠️"],
  music: ["🎵", "🎶", "🎧", "🎤"],
  kiss: ["😘", "😗", "😙", "😚", "💋"],
  hug: ["🤗"],
  thinking: ["🤔", "🧐"],
  shock: ["😱", "🤯", "😳", "😮", "😲"],
};

function PreviewPlayMark({ on }: { on: boolean }) {
  const PLAY = [
    [7, 4, 13, 7.6, 13, 16.4, 7, 20],
    [13, 7.6, 19, 12, 19, 12, 13, 16.4],
  ];
  const PAUSE = [
    [7, 5, 10.5, 5, 10.5, 19, 7, 19],
    [13.5, 5, 17, 5, 17, 19, 13.5, 19],
  ];
  const [t, setT] = useState(on ? 1 : 0);
  const now = useRef(t);
  now.current = t;
  useEffect(() => {
    const from = now.current;
    const to = on ? 1 : 0;
    const t0 = performance.now();
    let raf = 0;
    const step = (ts: number) => {
      const u = Math.min(1, (ts - t0) / 220);
      setT(from + (to - from) * (1 - Math.pow(1 - u, 4)));
      if (u < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [on]);
  const d = PLAY.map((q, k) => {
    const p = q.map((v, i) => (v + (PAUSE[k][i] - v) * t).toFixed(2));
    return `M${p[0]} ${p[1]}L${p[2]} ${p[3]}L${p[4]} ${p[5]}L${p[6]} ${p[7]}Z`;
  }).join("");
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
      <path d={d} fill="currentColor" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}

interface ChatModalProps {
  userId: string;
  userNameDisplay: string;
  friends: Friendship[];
  onClose: () => void;
  onRefreshUnreadCount?: () => void;
  onStartCall?: (friendId: string, friendName: string, friendImage: string | undefined, callType: "audio" | "video") => void;
  initialFriendId?: string | null;
}

export default function ChatModal({
  userId,
  userNameDisplay,
  friends,
  onClose,
  onRefreshUnreadCount,
  onStartCall,
  initialFriendId,
}: ChatModalProps) {
  const [activeFriend, setActiveFriend] = useState<Friendship | null>(null);
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [conversationQuery, setConversationQuery] = useState("");
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [dismissedDraftUrl, setDismissedDraftUrl] = useState<string | null>(null);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [profiles, setProfiles] = useState<Record<string, UserProfileData>>({});
  const [convoMeta, setConvoMeta] = useState<Record<string, FriendConversationMeta>>({});
  const [isWide, setIsWide] = useState(false);
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | "unsupported">(getNotificationPermission());
  const [isMuted, setIsMuted] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    const perm = getNotificationPermission();
    if (perm !== "granted") return true;
    return isNotificationsMuted();
  });
  const [pushStatusMessage, setPushStatusMessage] = useState<string | null>(null);
  const [isEmojiPickerOpen, setIsEmojiPickerOpen] = useState(false);
  const [emojiSearch, setEmojiSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("smileys");
  const [isFriendTyping, setIsFriendTyping] = useState(false);
  const typingTimeoutRef = useRef<any>(null);
  const friendTypingTimerRef = useRef<any>(null);

  const filteredEmojis = useMemo(() => {
    const q = emojiSearch.trim().toLowerCase();
    if (!q) {
      const cat = EMOJI_CATEGORIES.find(c => c.id === selectedCategory);
      return cat ? cat.emojis : EMOJI_CATEGORIES[0].emojis;
    }
    const matched = new Set<string>();
    for (const [key, list] of Object.entries(EMOJI_KEYWORD_MAP)) {
      if (key.includes(q) || q.includes(key)) {
        list.forEach(e => matched.add(e));
      }
    }
    const matchedCategories = EMOJI_CATEGORIES.filter(c => c.name.toLowerCase().includes(q) || c.id.toLowerCase().includes(q));
    matchedCategories.forEach(c => c.emojis.forEach(e => matched.add(e)));

    if (matched.size > 0) {
      return Array.from(matched);
    }

    const all = EMOJI_CATEGORIES.flatMap(c => c.emojis);
    const directMatches = all.filter(e => e.includes(q));
    return directMatches.length > 0 ? directMatches : EMOJI_CATEGORIES[0].emojis;
  }, [emojiSearch, selectedCategory]);

  const handleInsertEmoji = (emoji: string) => {
    const input = chatInputRef.current;
    if (!input) {
      setDraft(prev => prev + emoji);
      return;
    }

    const start = input.selectionStart ?? draft.length;
    const end = input.selectionEnd ?? draft.length;
    const nextDraft = draft.substring(0, start) + emoji + draft.substring(end);
    setDraft(nextDraft);

    requestAnimationFrame(() => {
      input.focus();
      const nextPos = start + emoji.length;
      input.setSelectionRange(nextPos, nextPos);
    });
  };

  // Sync push subscription on mount if permission was granted and not muted
  useEffect(() => {
    if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted" && userId) {
      if (!isNotificationsMuted()) {
        registerPushNotifications(userId).catch(() => {});
      }
    }
  }, [userId]);

  // Listen for global mute state changes
  useEffect(() => {
    const handleMuteChange = (e: any) => {
      const muted = e.detail?.muted ?? isNotificationsMuted();
      setIsMuted(muted);
    };
    window.addEventListener("dreamit:notif-mute-change", handleMuteChange);
    return () => window.removeEventListener("dreamit:notif-mute-change", handleMuteChange);
  }, []);

  const handleToggleNotification = async () => {
    const currentPermission = getNotificationPermission();
    const currentlyActive = !isMuted && currentPermission === "granted";

    if (currentlyActive) {
      // ─── ACTION: MUTE ───
      setNotificationsMuted(true);
      setIsMuted(true);
      if (userId) {
        unregisterPushNotifications(userId).catch(() => {});
      }
      setPushStatusMessage("🔕 Notifications muted");
      setTimeout(() => setPushStatusMessage(null), 3000);
    } else {
      // ─── ACTION: UNMUTE / ACTIVATE ───
      setNotificationsMuted(false);
      setIsMuted(false);

      if (isPushSupported() && userId) {
        const res = await registerPushNotifications(userId);
        setNotifPermission(res.permission);
        if (res.success) {
          playNotificationChime();
          setPushStatusMessage("🔔 Notifications active (Lock screen & sound on)");
          setTimeout(() => setPushStatusMessage(null), 3500);
        } else {
          setIsMuted(true);
          setNotificationsMuted(true);
          setPushStatusMessage(res.error || "Permission not granted.");
          setTimeout(() => setPushStatusMessage(null), 3500);
        }
      } else {
        const res = await requestNotificationPermission();
        setNotifPermission(res);
        if (res === "granted") {
          playNotificationChime();
          setPushStatusMessage("🔔 Notifications active");
          setTimeout(() => setPushStatusMessage(null), 3500);
        } else {
          setIsMuted(true);
          setNotificationsMuted(true);
        }
      }
    }
  };
  
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const chatInputRef = useRef<HTMLInputElement>(null);
  const [finderNotice, setFinderNotice] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const dragCounterRef = useRef(0);

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current += 1;
    if (e.dataTransfer.items && e.dataTransfer.items.length > 0) {
      setIsDragging(true);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = "copy";
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current -= 1;
    if (dragCounterRef.current <= 0) {
      dragCounterRef.current = 0;
      setIsDragging(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current = 0;
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const file = e.dataTransfer.files[0];
      if (file.size > 25 * 1024 * 1024) {
        alert("File size must be strictly under 25MB.");
        return;
      }
      setSelectedFile(file);
      setFinderNotice(null);
    }
  };

  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);
  
  const handleDeleteForEveryone = async (msgId: string) => {
    // Save original for rollback if network/policy fails
    const originalMessages = [...messages];
    setMessages(prev => prev.filter(m => m.id !== msgId));
    setMenuOpenId(null);
    const success = await deleteDirectMessage(msgId);
    if (!success) {
      console.warn("[Chat] Failed to delete message from server, rolling back");
      setMessages(originalMessages);
      alert("Failed to delete message. Please check permissions or network.");
    }
  };
  
  const handleDeleteForMe = async (msgId: string, isSender: boolean) => {
    const originalMessages = [...messages];
    setMessages(prev => prev.filter(m => m.id !== msgId));
    setMenuOpenId(null);
    const success = await hideDirectMessage(msgId, isSender);
    if (!success) {
      console.warn("[Chat] Failed to hide message from server, rolling back");
      setMessages(originalMessages);
      alert("Failed to delete message for you. Please check permissions or network.");
    }
  };

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const isInitialLoadRef = useRef(true);
  const isNearBottomRef = useRef(true);
  const initialFriendHandledRef = useRef<string | null>(null);

  // Keep stable refs to avoid tearing down subscriptions or re-running effects
  const onRefreshUnreadCountRef = useRef(onRefreshUnreadCount);
  onRefreshUnreadCountRef.current = onRefreshUnreadCount;

  const activeFriendRef = useRef(activeFriend);
  activeFriendRef.current = activeFriend;

  const friendsRef = useRef(friends);
  friendsRef.current = friends;

  const profilesRef = useRef(profiles);
  profilesRef.current = profiles;

  // Instant or smooth scroll to bottom
  const scrollToBottom = (smooth = false) => {
    if (messagesContainerRef.current) {
      if (smooth) {
        messagesContainerRef.current.scrollTo({
          top: messagesContainerRef.current.scrollHeight,
          behavior: "smooth",
        });
      } else {
        messagesContainerRef.current.scrollTop = messagesContainerRef.current.scrollHeight;
      }
    } else if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: smooth ? "smooth" : "auto" });
    }
  };

  // Track whether the user is scrolled near the bottom (within 120px)
  const handleContainerScroll = () => {
    if (!messagesContainerRef.current) return;
    const c = messagesContainerRef.current;
    const nearBottom = c.scrollHeight - c.scrollTop - c.clientHeight < 120;
    isNearBottomRef.current = nearBottom;
    const shouldShow = c.scrollHeight - c.clientHeight > 160 && !nearBottom;
    setShowScrollBottom((prev) => (prev === shouldShow ? prev : shouldShow));
  };

  // Reset initial load flag when switching friends to force instant positioning at latest messages
  const activeFriendId = activeFriend
    ? activeFriend.requester_id === userId
      ? activeFriend.target_id
      : activeFriend.requester_id
    : null;

  useEffect(() => {
    isInitialLoadRef.current = true;
    isNearBottomRef.current = true;
    setShowScrollBottom(false);
    setIsFriendTyping(false);
  }, [activeFriendId]);

  // Subscribe to friend's typing broadcast indicator
  useEffect(() => {
    if (!userId || !activeFriendId) return;

    setIsFriendTyping(false);
    const unsubscribe = subscribeToTypingStatus(userId, activeFriendId, (isTyping) => {
      setIsFriendTyping(isTyping);

      if (friendTypingTimerRef.current) {
        clearTimeout(friendTypingTimerRef.current);
      }

      if (isTyping) {
        // Auto-dismiss indicator if no new typing ping arrives within 4 seconds
        friendTypingTimerRef.current = setTimeout(() => {
          setIsFriendTyping(false);
        }, 4000);

        // Keep view pinned to bottom if user is near bottom
        if (messagesContainerRef.current && isNearBottomRef.current) {
          requestAnimationFrame(() => {
            if (messagesContainerRef.current && isNearBottomRef.current) {
              messagesContainerRef.current.scrollTop = messagesContainerRef.current.scrollHeight;
            }
          });
        }
      }
    });

    return () => {
      unsubscribe();
      if (friendTypingTimerRef.current) {
        clearTimeout(friendTypingTimerRef.current);
      }
    };
  }, [userId, activeFriendId]);

  // Handle typing ping when current user types in the input box
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setDraft(val);

    if (!userId || !activeFriendId) return;

    // Send typing: true
    sendTypingStatus(userId, activeFriendId, true);

    // Debounce typing: false after 1.8 seconds of inactivity
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }

    typingTimeoutRef.current = setTimeout(() => {
      if (userId && activeFriendId) {
        sendTypingStatus(userId, activeFriendId, false);
      }
    }, 1800);
  };

  // Instantly position at recent chats before browser paint (eliminating top-to-bottom scroll animations)
  useLayoutEffect(() => {
    const container = messagesContainerRef.current;
    if (!container) return;

    if (isInitialLoadRef.current) {
      container.scrollTop = container.scrollHeight;
      const raf = requestAnimationFrame(() => {
        if (messagesContainerRef.current) {
          messagesContainerRef.current.scrollTop = messagesContainerRef.current.scrollHeight;
        }
      });
      if (!loadingMessages && messages.length > 0) {
        isInitialLoadRef.current = false;
        isNearBottomRef.current = true;
      }
      return () => cancelAnimationFrame(raf);
    } else if (isNearBottomRef.current) {
      container.scrollTop = container.scrollHeight;
    }
  }, [messages, loadingMessages]);

  useEffect(() => {
    if (friends.length > 0 && userId) {
      const identifiers: string[] = [];
      friends.forEach((f) => {
        const isRequester = f.requester_id === userId;
        const friendId = isRequester ? f.target_id : f.requester_id;
        const friendName = isRequester ? (f.target_actual_identifier || f.target_identifier) : f.requester_identifier;
        if (friendId && friendId !== userId) identifiers.push(friendId);
        if (friendName) identifiers.push(friendName);
      });
      if (identifiers.length > 0) {
        fetchUserProfiles(identifiers).then(setProfiles);
      }
    }
  }, [friends, userId]);

  // Load conversation metadata (latest message timestamp, unread counts)
  useEffect(() => {
    if (!userId) return;
    fetchFriendsConversationMeta(userId).then(setConvoMeta);

    const interval = setInterval(() => {
      fetchFriendsConversationMeta(userId).then((newMeta) => {
        setConvoMeta((prev) => {
          const prevKeys = Object.keys(prev);
          const newKeys = Object.keys(newMeta);
          if (prevKeys.length !== newKeys.length) return newMeta;
          let changed = false;
          for (const k of newKeys) {
            if (
              prev[k]?.lastMessageAt !== newMeta[k]?.lastMessageAt ||
              prev[k]?.unreadCount !== newMeta[k]?.unreadCount ||
              prev[k]?.lastMessageText !== newMeta[k]?.lastMessageText
            ) {
              changed = true;
              break;
            }
          }
          return changed ? newMeta : prev;
        });
      });
    }, 15000);

    return () => clearInterval(interval);
  }, [userId]);

  const getFriendName = React.useCallback((f: Friendship) => {
    return f.requester_id === userId
      ? f.target_actual_identifier || f.target_identifier
      : f.requester_identifier;
  }, [userId]);

  const getFriendProfile = React.useCallback((f: Friendship): UserProfileData | null => {
    const isRequester = f.requester_id === userId;
    const friendId = isRequester ? f.target_id : f.requester_id;
    const friendName = isRequester ? (f.target_actual_identifier || f.target_identifier) : f.requester_identifier;

    // Strictly ensure the current logged-in user is never returned as friend profile
    if (friendId && friendId !== userId) {
      const p = profiles[friendId];
      if (p && p.id !== userId) return p;
    }

    if (friendName) {
      const p = profiles[friendName] || profiles[friendName.toLowerCase()];
      if (p && p.id !== userId) return p;
    }

    return null;
  }, [userId, profiles]);

  const getFriendNameRef = useRef(getFriendName);
  getFriendNameRef.current = getFriendName;

  const getFriendProfileRef = useRef(getFriendProfile);
  getFriendProfileRef.current = getFriendProfile;

  // Sort friends so that friends with the most recent messages appear at the very top
  const sortedFriends = React.useMemo(() => {
    // Deduplicate friends by other user's identity to prevent duplicate rows in the UI
    const seen = new Set<string>();
    const deduplicated = friends.filter((f) => {
      const isRequester = f.requester_id === userId;
      const otherId = isRequester ? f.target_id : f.requester_id;
      const otherName = isRequester ? (f.target_actual_identifier || f.target_identifier) : f.requester_identifier;
      const key = (otherId || otherName || f.id).toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    return deduplicated.sort((a, b) => {
      const friendIdA = a.requester_id === userId ? a.target_id : a.requester_id;
      const friendIdB = b.requester_id === userId ? b.target_id : b.requester_id;

      const timeA = friendIdA && convoMeta[friendIdA]?.lastMessageAt ? new Date(convoMeta[friendIdA].lastMessageAt!).getTime() : 0;
      const timeB = friendIdB && convoMeta[friendIdB]?.lastMessageAt ? new Date(convoMeta[friendIdB].lastMessageAt!).getTime() : 0;

      if (timeA !== timeB) {
        return timeB - timeA; // Newest conversation always jumps to the top
      }

      const nameA = getFriendName(a) || "";
      const nameB = getFriendName(b) || "";
      return nameA.localeCompare(nameB);
    });
  }, [friends, convoMeta, userId, getFriendName]);

  const handleSelectFriend = async (friend: Friendship) => {
    const friendId = friend.requester_id === userId ? friend.target_id : friend.requester_id;
    const currentFriendId = activeFriendRef.current
      ? activeFriendRef.current.requester_id === userId
        ? activeFriendRef.current.target_id
        : activeFriendRef.current.requester_id
      : null;

    if (friendId === currentFriendId) {
      // Already selected, do not wipe state or reload
      return;
    }

    setMessages([]);
    setLoadingMessages(true);
    isInitialLoadRef.current = true;
    isNearBottomRef.current = true;

    setActiveFriend(friend);
    if (friendId) {
      // Clear unread count locally immediately for instant responsiveness
      setConvoMeta((prev) => {
        if (!prev[friendId] || prev[friendId].unreadCount === 0) return prev;
        return {
          ...prev,
          [friendId]: {
            ...prev[friendId],
            unreadCount: 0,
          },
        };
      });
      await markMessagesAsRead(userId, friendId);
      onRefreshUnreadCountRef.current?.();
    }
  };

  // Select initial friend if provided as prop (only once per initialFriendId)
  useEffect(() => {
    if (initialFriendId && friends.length > 0) {
      if (initialFriendHandledRef.current === initialFriendId) return;
      const match = friends.find((f) => {
        const fId = f.requester_id === userId ? f.target_id : f.requester_id;
        return fId === initialFriendId;
      });
      if (match) {
        initialFriendHandledRef.current = initialFriendId;
        handleSelectFriend(match);
      }
    }
  }, [initialFriendId, friends, userId]);

  // Listen for outside notification click event to open specific friend chat
  useEffect(() => {
    const handleOpenChatEvent = (e: any) => {
      const targetFriendId = e.detail?.friendId;
      if (!targetFriendId || !friends.length) return;
      const match = friends.find((f) => {
        const fId = f.requester_id === userId ? f.target_id : f.requester_id;
        return fId === targetFriendId;
      });
      if (match) {
        handleSelectFriend(match);
      }
    };
    window.addEventListener("dreamit:open-chat", handleOpenChatEvent);
    return () => window.removeEventListener("dreamit:open-chat", handleOpenChatEvent);
  }, [friends, userId]);

  // When user returns to tab, mark active friend messages as read and silently refresh if needed
  useEffect(() => {
    const handleReturnToTab = () => {
      if (!isTabInactive() && activeFriendRef.current) {
        const curFriend = activeFriendRef.current;
        const friendId = curFriend.requester_id === userId ? curFriend.target_id : curFriend.requester_id;
        if (friendId) {
          markMessagesAsRead(userId, friendId);
          onRefreshUnreadCountRef.current?.();
          fetchDirectMessages(userId, friendId)
            .then((freshMsgs) => {
              if (!activeFriendRef.current) return;
              const currentId =
                activeFriendRef.current.requester_id === userId
                  ? activeFriendRef.current.target_id
                  : activeFriendRef.current.requester_id;
              if (currentId === friendId && freshMsgs.length > 0) {
                setMessages(freshMsgs);
              }
            })
            .catch(() => {
              /* Keep existing messages on transient network/JWT error */
            });
        }
      }
    };
    window.addEventListener("focus", handleReturnToTab);
    window.addEventListener("visibilitychange", handleReturnToTab);
    return () => {
      window.removeEventListener("focus", handleReturnToTab);
      window.removeEventListener("visibilitychange", handleReturnToTab);
    };
  }, [userId]);

  // Load messages when active friend changes
  useEffect(() => {
    if (!activeFriendId) return;

    let isCancelled = false;

    const loadMessages = async (attempt = 0) => {
      if (attempt === 0) {
        setLoadingMessages(true);
        isInitialLoadRef.current = true;
      }
      try {
        const msgs = await fetchDirectMessages(userId, activeFriendId);
        if (isCancelled) return;
        setMessages(msgs);
        setLoadingMessages(false);

        // Mark as read when we open the chat (only if visible)
        if (!isTabInactive()) {
          await markMessagesAsRead(userId, activeFriendId);
          onRefreshUnreadCountRef.current?.();
        }
      } catch {
        if (isCancelled) return;
        if (attempt === 0) {
          // Retry once after brief delay so Clerk JWT provider can refresh
          setTimeout(() => {
            if (!isCancelled) loadMessages(1);
          }, 600);
        } else {
          setLoadingMessages(false);
        }
      }
    };
    
    loadMessages();

    return () => {
      isCancelled = true;
    };
  }, [activeFriendId, userId]);

  // Subscribe to real-time messages across ALL friends once
  useEffect(() => {
    if (!userId) return;

    const unsubscribe = subscribeToDirectMessages(
      userId,
      (newMsg) => {
        const otherUserId = newMsg.sender_id === userId ? newMsg.receiver_id : newMsg.sender_id;
        if (!otherUserId) return;

        const curActiveFriend = activeFriendRef.current;
        const currentActiveFriendId = curActiveFriend
          ? curActiveFriend.requester_id === userId
            ? curActiveFriend.target_id
            : curActiveFriend.requester_id
          : null;

        const isCurrentChatActive = currentActiveFriendId === otherUserId;
        const isIncoming = newMsg.sender_id === otherUserId && newMsg.receiver_id === userId;
        const inactive = isTabInactive();

        // 1. Update conversation metadata (this causes friend to reorder to top immediately & tracks unread counts)
        setConvoMeta((prev) => {
          const prevMeta = prev[otherUserId] || { lastMessageAt: null, lastMessageText: null, unreadCount: 0 };
          const shouldCountUnread = isIncoming && (!isCurrentChatActive || inactive);

          return {
            ...prev,
            [otherUserId]: {
              lastMessageAt: newMsg.created_at,
              lastMessageText: formatMessageSnippet(newMsg),
              unreadCount: shouldCountUnread ? (prevMeta.unreadCount || 0) + 1 : (isCurrentChatActive && !inactive ? 0 : prevMeta.unreadCount || 0),
            },
          };
        });

        // 2. If it belongs to currently open chat, append to messages
        if (isCurrentChatActive) {
          setMessages((prev) => {
            if (prev.find((m) => m.id === newMsg.id)) return prev;
            return [...prev, newMsg];
          });
          if (isIncoming) {
            // Only mark as read if the tab is visible and focused
            if (!inactive) {
              markMessagesAsRead(userId, otherUserId);
              onRefreshUnreadCountRef.current?.();
            }
          }
        } else if (isIncoming) {
          onRefreshUnreadCountRef.current?.();
        }

        // 3. PUSH OUTSIDE NOTIFICATION IF IN ANOTHER TAB OR LOOKING AT ANOTHER CHAT
        if (isIncoming && (inactive || !isCurrentChatActive)) {
          const allFriends = friendsRef.current;
          const friendObj = allFriends.find(
            (f) => (f.requester_id === userId ? f.target_id : f.requester_id) === otherUserId
          );
          const friendName = friendObj ? getFriendNameRef.current(friendObj) : (profilesRef.current[otherUserId]?.username || "Friend");
          const friendAvatar = friendObj ? getFriendProfileRef.current(friendObj)?.image_url : (otherUserId !== userId ? profilesRef.current[otherUserId]?.image_url : undefined);

          pushMessageNotification({
            message: newMsg,
            senderName: friendName,
            senderAvatar: friendAvatar,
            onOpenChat: (fId) => {
              const targetFriend = friendsRef.current.find(
                (f) => (f.requester_id === userId ? f.target_id : f.requester_id) === fId
              );
              if (targetFriend) {
                handleSelectFriend(targetFriend);
              }
            },
          });
        }
      },
      (deletedMsgId) => {
        setMessages((prev) => prev.filter((m) => m.id !== deletedMsgId));
      },
      (hiddenMsg) => {
        // Check if it's hidden for the current user
        if (hiddenMsg.sender_id === userId && hiddenMsg.deleted_by_sender) {
          setMessages((prev) => prev.filter((m) => m.id !== hiddenMsg.id));
        }
        if (hiddenMsg.receiver_id === userId && hiddenMsg.deleted_by_receiver) {
          setMessages((prev) => prev.filter((m) => m.id !== hiddenMsg.id));
        }
      }
    );

    return () => {
      unsubscribe();
    };
  }, [userId]);

  // ─── Bencho-Inspired Live Voice Note Recording & Preview System ───
  const VOICE_SAMPLE_MS = 70;
  const VOICE_CANCEL_PX = 90;
  const VOICE_MIN_MS = 500;
  const VOICE_MAX_MS = 60000;
  const VOICE_BARS = 24;

  type VoicePhase = "idle" | "rec" | "cancel" | "clip";
  interface RecordedVoiceClip {
    blob: Blob;
    url: string;
    mime: string;
    raw: number[];
    ms: number;
  }

  const [voicePhase, setVoicePhase] = useState<VoicePhase>("idle");
  const [voiceLevels, setVoiceLevels] = useState<number[]>([]);
  const [voiceMs, setVoiceMs] = useState(0);
  const [voicePull, setVoicePull] = useState(0);
  const [voiceLocked, setVoiceLocked] = useState(false);
  const [recordedClip, setRecordedClip] = useState<RecordedVoiceClip | null>(null);
  const [isPlayingClip, setIsPlayingClip] = useState(false);
  const [isSendingVoice, setIsSendingVoice] = useState(false);

  const voicePhaseRef = useRef<VoicePhase>("idle");
  const voiceRawRef = useRef<number[]>([]);
  const voiceT0Ref = useRef(0);
  const voicePullRef = useRef(0);
  const voiceStartXRef = useRef(0);
  const voiceLockedRef = useRef(false);
  const pointerDownTimeRef = useRef(0);
  const pendingStopRef = useRef<"discard" | "lock" | "preview" | null>(null);
  const gestureCleanupRef = useRef<(() => void) | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<number | null>(null);
  const cancelTimeoutRef = useRef<number | null>(null);
  const audioStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const analyserDataRef = useRef<Uint8Array<ArrayBuffer> | null>(null);

  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const previewWaveRef = useRef<HTMLDivElement>(null);
  const previewTimeRef = useRef<HTMLSpanElement>(null);
  const previewRafRef = useRef(0);
  const previewScrubRef = useRef(false);
  const recordedClipRef = useRef<RecordedVoiceClip | null>(null);
  recordedClipRef.current = recordedClip;

  const setVPhase = (next: VoicePhase) => {
    voicePhaseRef.current = next;
    setVoicePhase(next);
  };

  const formatVoiceClock = (ms: number) => {
    const s = Math.floor(Math.max(0, ms) / 1000);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  };

  const resampleBars = (src: number[], n: number) => {
    if (!src.length) return Array(n).fill(0.14);
    return Array.from({ length: n }, (_, i) => {
      const a = Math.floor((i * src.length) / n);
      const b = Math.max(a + 1, Math.floor(((i + 1) * src.length) / n));
      let m = 0;
      for (let k = a; k < b && k < src.length; k++) m = Math.max(m, src[k]);
      return Math.max(0.1, m);
    });
  };

  const stopPreviewAudio = () => {
    cancelAnimationFrame(previewRafRef.current);
    previewRafRef.current = 0;
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
    }
    setIsPlayingClip(false);
  };

  const paintPreviewProgress = (ratio: number, totalMs: number) => {
    const clamped = Math.min(1, Math.max(0, ratio));
    previewWaveRef.current?.style.setProperty("--prog", clamped.toFixed(4));
    if (previewTimeRef.current) {
      previewTimeRef.current.textContent = formatVoiceClock(
        clamped > 0 && clamped < 1 ? clamped * totalMs : totalMs
      );
    }
  };

  const releaseAudioHardware = () => {
    if (recordingTimerRef.current !== null) {
      window.clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    if (audioStreamRef.current) {
      audioStreamRef.current.getTracks().forEach((track) => track.stop());
      audioStreamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    analyserRef.current = null;
    analyserDataRef.current = null;
  };

  const cleanupRecording = (revokeClip = true) => {
    stopPreviewAudio();
    if (cancelTimeoutRef.current !== null) {
      window.clearTimeout(cancelTimeoutRef.current);
      cancelTimeoutRef.current = null;
    }
    releaseAudioHardware();
    mediaRecorderRef.current = null;
    audioChunksRef.current = [];
    voiceRawRef.current = [];
    voicePullRef.current = 0;
    voiceLockedRef.current = false;
    setVoicePull(0);
    setVoiceLocked(false);
    setVoiceLevels([]);
    setVoiceMs(0);
    if (revokeClip && recordedClipRef.current) {
      URL.revokeObjectURL(recordedClipRef.current.url);
      if (previewAudioRef.current) {
        previewAudioRef.current.src = "";
        previewAudioRef.current = null;
      }
      setRecordedClip(null);
    }
    setVPhase("idle");
  };

  const closeVoiceWithFold = () => {
    stopPreviewAudio();
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.onstop = null;
      try {
        mediaRecorderRef.current.stop();
      } catch {
        /* ignore */
      }
    }
    releaseAudioHardware();
    mediaRecorderRef.current = null;
    audioChunksRef.current = [];
    setVPhase("cancel");
    if (cancelTimeoutRef.current !== null) window.clearTimeout(cancelTimeoutRef.current);
    cancelTimeoutRef.current = window.setTimeout(() => {
      cleanupRecording(true);
    }, 320);
  };

  const cancelVoiceRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.onstop = null;
      try {
        mediaRecorderRef.current.stop();
      } catch {
        /* ignore */
      }
    }
    cleanupRecording(true);
  };

  const readMicAmplitude = (elapsedSec: number) => {
    const analyser = analyserRef.current;
    const buf = analyserDataRef.current;
    if (analyser && buf) {
      analyser.getByteTimeDomainData(buf);
      let sumSq = 0;
      for (let i = 0; i < buf.length; i++) {
        const centered = (buf[i] - 128) / 128;
        sumSq += centered * centered;
      }
      const rms = Math.sqrt(sumSq / buf.length);
      return Math.min(1, Math.max(0.08, rms * 3.8));
    }
    const syll = Math.abs(Math.sin(elapsedSec * 6.1) * Math.sin(elapsedSec * 1.9 + 0.7));
    return Math.min(1, 0.08 + syll * 0.55);
  };

  const uploadAndSendAudioBlob = async (audioBlob: Blob, recordedMime: string) => {
    if (!activeFriend) return;
    const friendId =
      activeFriend.requester_id === userId ? activeFriend.target_id : activeFriend.requester_id;
    if (!friendId || audioBlob.size < 500) return;

    setIsSendingVoice(true);
    try {
      const ext = recordedMime.includes("mp4") ? "m4a" : recordedMime.includes("ogg") ? "ogg" : "webm";
      let voiceFile: any = audioBlob;
      try {
        if (typeof window !== "undefined" && typeof window.File === "function") {
          voiceFile = new window.File([audioBlob], `voice_note_${Date.now()}.${ext}`, {
            type: recordedMime,
          });
        } else {
          voiceFile.name = `voice_note_${Date.now()}.${ext}`;
        }
      } catch {
        voiceFile = audioBlob;
        voiceFile.name = `voice_note_${Date.now()}.${ext}`;
      }

      const fileMeta = await uploadChatFile(userId, voiceFile);
      const newMsg = await sendDirectMessage(userId, friendId, "", fileMeta, userNameDisplay);
      if (newMsg) {
        isNearBottomRef.current = true;
        setMessages((prev) => {
          if (prev.find((m) => m.id === newMsg.id)) return prev;
          return [...prev, newMsg];
        });
        setConvoMeta((prev) => ({
          ...prev,
          [friendId]: {
            lastMessageAt: newMsg.created_at,
            lastMessageText: "🎙️ Voice message",
            unreadCount: 0,
          },
        }));
        scrollToBottom(true);
      }
    } catch (err: any) {
      console.error("Error sending voice message:", err);
      alert(err.message || "Failed to send voice message");
    } finally {
      cleanupRecording(true);
      setIsSendingVoice(false);
    }
  };

  const finishRecording = (mode: "discard" | "preview" | "send") => {
    if (voicePhaseRef.current !== "rec") return;
    const took = performance.now() - voiceT0Ref.current;

    if (mode === "discard" || took < VOICE_MIN_MS) {
      closeVoiceWithFold();
      return;
    }

    const recorder = mediaRecorderRef.current;
    if (!recorder) {
      closeVoiceWithFold();
      return;
    }

    if (recordingTimerRef.current !== null) {
      window.clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }

    const snapshotRaw = voiceRawRef.current.slice();
    recorder.onstop = async () => {
      const recordedMime = recorder.mimeType || "audio/webm";
      const audioBlob = new Blob(audioChunksRef.current, { type: recordedMime });
      releaseAudioHardware();

      if (audioBlob.size < 400) {
        closeVoiceWithFold();
        return;
      }

      if (mode === "send") {
        await uploadAndSendAudioBlob(audioBlob, recordedMime);
        return;
      }

      const clipUrl = URL.createObjectURL(audioBlob);
      const audioEl = new Audio(clipUrl);
      previewAudioRef.current = audioEl;
      audioEl.onended = () => {
        cancelAnimationFrame(previewRafRef.current);
        previewRafRef.current = 0;
        setIsPlayingClip(false);
        paintPreviewProgress(0, took);
      };

      voicePullRef.current = 0;
      voiceLockedRef.current = false;
      setVoicePull(0);
      setVoiceLocked(false);
      setRecordedClip({
        blob: audioBlob,
        url: clipUrl,
        mime: recordedMime,
        raw: snapshotRaw,
        ms: took,
      });
      setVPhase("clip");
    };

    try {
      recorder.stop();
    } catch {
      closeVoiceWithFold();
    }
  };

  const startVoiceRecording = async () => {
    if (voicePhaseRef.current !== "idle" || isUploading || isSendingVoice) return;
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        alert("Your browser does not support audio recording.");
        return;
      }

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      // Verify the user did not release/cancel while permission dialog was resolving
      if (voicePhaseRef.current === "cancel" || pendingStopRef.current === "discard") {
        pendingStopRef.current = null;
        stream.getTracks().forEach((t) => t.stop());
        cleanupRecording(true);
        return;
      }
      audioStreamRef.current = stream;

      try {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 256;
          source.connect(analyser);
          audioCtxRef.current = ctx;
          analyserRef.current = analyser;
          analyserDataRef.current = new Uint8Array(analyser.frequencyBinCount);
        }
      } catch {
        /* Fallback to simulated envelope if AudioContext unavailable */
      }

      let mimeType = "audio/webm;codecs=opus";
      if (typeof MediaRecorder !== "undefined") {
        if (!MediaRecorder.isTypeSupported(mimeType)) {
          mimeType = "audio/webm";
          if (!MediaRecorder.isTypeSupported(mimeType)) {
            mimeType = "audio/mp4";
            if (!MediaRecorder.isTypeSupported(mimeType)) {
              mimeType = "";
            }
          }
        }
      }

      const options = mimeType ? { mimeType } : undefined;
      const mediaRecorder = new MediaRecorder(stream, options);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      voiceRawRef.current = [];
      voicePullRef.current = 0;
      setVoiceLevels([]);
      setVoiceMs(0);
      setVoicePull(0);
      voiceT0Ref.current = performance.now();
      setVPhase("rec");

      if (pendingStopRef.current === "lock") {
        pendingStopRef.current = null;
        voiceLockedRef.current = true;
        setVoiceLocked(true);
      } else if (pendingStopRef.current === "preview") {
        pendingStopRef.current = null;
        // User released right as permission resolved; lock so they don't lose recording
        voiceLockedRef.current = true;
        setVoiceLocked(true);
      }

      mediaRecorder.start(100);

      if (recordingTimerRef.current !== null) window.clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = window.setInterval(() => {
        const took = performance.now() - voiceT0Ref.current;
        const amp = readMicAmplitude(took / 1000);
        voiceRawRef.current.push(amp);
        setVoiceLevels(voiceRawRef.current.slice(-48));
        setVoiceMs(took);
        if (took >= VOICE_MAX_MS) {
          finishRecording("preview");
        }
      }, VOICE_SAMPLE_MS);
    } catch (err: any) {
      console.error("Failed to access microphone:", err);
      cleanupRecording(true);
      alert(
        err.name === "NotAllowedError" || err.name === "PermissionDeniedError"
          ? "Microphone access was denied. Please allow microphone permissions in your browser to record voice messages."
          : "Could not access microphone."
      );
    }
  };

  const toggleClipPreviewPlayback = () => {
    const audio = previewAudioRef.current;
    const clip = recordedClipRef.current;
    if (!audio || !clip) return;

    if (isPlayingClip) {
      stopPreviewAudio();
      return;
    }

    audio
      .play()
      .then(() => {
        setIsPlayingClip(true);
        const tick = () => {
          if (!previewAudioRef.current || !recordedClipRef.current) return;
          const curAudio = previewAudioRef.current;
          const totalMs =
            curAudio.duration && isFinite(curAudio.duration)
              ? curAudio.duration * 1000
              : recordedClipRef.current.ms;
          if (!previewScrubRef.current && totalMs > 0) {
            paintPreviewProgress((curAudio.currentTime * 1000) / totalMs, totalMs);
          }
          previewRafRef.current = requestAnimationFrame(tick);
        };
        previewRafRef.current = requestAnimationFrame(tick);
      })
      .catch((err) => console.warn("Preview playback error:", err));
  };

  const seekPreviewClip = (clientX: number) => {
    const el = previewWaveRef.current;
    const audio = previewAudioRef.current;
    const clip = recordedClipRef.current;
    if (!el || !audio || !clip) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    const totalSec = audio.duration && isFinite(audio.duration) ? audio.duration : clip.ms / 1000;
    audio.currentTime = ratio * totalSec;
    paintPreviewProgress(ratio, totalSec * 1000);
  };

  const sendRecordedClip = async () => {
    const clip = recordedClipRef.current;
    if (!clip || isSendingVoice) return;
    stopPreviewAudio();
    await uploadAndSendAudioBlob(clip.blob, clip.mime);
  };

  // Window-level pointer gesture tracking so unmounting the Hold button never breaks slide-to-cancel
  const handleMicPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (voicePhaseRef.current !== "idle" || isUploading || isSendingVoice) return;
    gestureCleanupRef.current?.();

    voiceStartXRef.current = e.clientX;
    pointerDownTimeRef.current = performance.now();
    voicePullRef.current = 0;
    voiceLockedRef.current = false;
    pendingStopRef.current = null;

    const cleanup = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      gestureCleanupRef.current = null;
    };

    const onMove = (ev: PointerEvent) => {
      if (voiceLockedRef.current) return;
      const p = Math.min(1, Math.max(0, (voiceStartXRef.current - ev.clientX) / VOICE_CANCEL_PX));
      voicePullRef.current = p;
      if (voicePhaseRef.current === "rec") {
        setVoicePull(p);
      }
    };

    const onUp = () => {
      cleanup();
      const elapsed = performance.now() - pointerDownTimeRef.current;
      if (voicePhaseRef.current === "rec") {
        if (voicePullRef.current >= 1) {
          finishRecording("discard");
          return;
        }
        if (elapsed < 320 && voicePullRef.current < 0.25) {
          voiceLockedRef.current = true;
          setVoiceLocked(true);
        } else {
          finishRecording("preview");
        }
      } else {
        pendingStopRef.current =
          voicePullRef.current >= 1 ? "discard" : elapsed < 320 ? "lock" : "preview";
      }
    };

    const onCancel = () => {
      cleanup();
      if (voicePhaseRef.current === "rec" && !voiceLockedRef.current) {
        finishRecording("discard");
      } else {
        pendingStopRef.current = "discard";
      }
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerup", onUp, { once: true });
    window.addEventListener("pointercancel", onCancel, { once: true });
    gestureCleanupRef.current = cleanup;

    startVoiceRecording();
  };

  // Cancel recording if friend changes or modal unmounts
  useEffect(() => {
    return () => {
      gestureCleanupRef.current?.();
      cancelVoiceRecording();
    };
  }, [activeFriend]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!draft.trim() && !selectedFile) || !activeFriend || isUploading) return;
    
    const friendId = activeFriend.requester_id === userId ? activeFriend.target_id : activeFriend.requester_id;
    if (!friendId) return;

    const content = draft.trim();
    
    // Process File if exists
    let fileMeta = undefined;
    if (selectedFile) {
      setIsUploading(true);
      try {
        fileMeta = await uploadChatFile(userId, selectedFile);
      } catch (err: any) {
        alert(err.message || "Failed to upload file");
        setIsUploading(false);
        return;
      }
      setIsUploading(false);
    }

    setDraft(""); // Optimistic clear
    setDismissedDraftUrl(null);
    setSelectedFile(null);
    setIsEmojiPickerOpen(false);

    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }
    sendTypingStatus(userId, friendId, false);

    const newMsg = await sendDirectMessage(userId, friendId, content, fileMeta, userNameDisplay);
    if (newMsg) {
      isNearBottomRef.current = true;
      setMessages((prev) => {
        if (prev.find((m) => m.id === newMsg.id)) return prev;
        return [...prev, newMsg];
      });
      // Move this friend to the top with latest snippet
      setConvoMeta((prev) => ({
        ...prev,
        [friendId]: {
          lastMessageAt: newMsg.created_at,
          lastMessageText: formatMessageSnippet(newMsg),
          unreadCount: 0,
        },
      }));
      scrollToBottom();
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) {
      alert("File size must be strictly under 25MB.");
      return;
    }
    setSelectedFile(file);
    e.target.value = ''; // reset
  };

  // ─── Clipboard Paste Handler (Ctrl+V / Cmd+V for images & files) ───
  const processPaste = async (e: React.ClipboardEvent | ClipboardEvent) => {
    try {
      const result = await extractFilesFromClipboard(e);
      if (result.files.length > 0) {
        e.preventDefault();
        const fileToAttach = result.files.find((f) => f.type.startsWith("image/")) || result.files[0];
        if (fileToAttach.size > 25 * 1024 * 1024) {
          alert("File size must be strictly under 25MB.");
          return;
        }
        setSelectedFile(fileToAttach);
        setFinderNotice(null);
      } else if (result.isLocalFinderFile) {
        e.preventDefault();
        setFinderNotice(result.localFileName || "file");
      }
    } catch (err) {
      console.warn("[ChatModal] Paste extraction error:", err);
    }
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    processPaste(e);
  };

  // Global window paste listener: paste images/files from anywhere while chatting
  useEffect(() => {
    if (!activeFriend) return;

    const handleWindowPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement;
      // Do not intercept if user is typing in another input (e.g. friend search)
      if (target && target.tagName === "INPUT" && target !== chatInputRef.current) {
        return;
      }
      if (target && target.tagName === "TEXTAREA") {
        return;
      }
      processPaste(e);
    };

    window.addEventListener("paste", handleWindowPaste);
    return () => {
      window.removeEventListener("paste", handleWindowPaste);
    };
  }, [activeFriend]);

  const selectedFilePreviewUrl = React.useMemo(() => {
    if (selectedFile && selectedFile.type.startsWith("image/")) {
      return URL.createObjectURL(selectedFile);
    }
    return null;
  }, [selectedFile]);

  React.useEffect(() => {
    return () => {
      if (selectedFilePreviewUrl) {
        URL.revokeObjectURL(selectedFilePreviewUrl);
      }
    };
  }, [selectedFilePreviewUrl]);

  const activeFriendName = activeFriend ? getFriendName(activeFriend) : "";

  const totalUnread = useMemo(() => {
    return sortedFriends.reduce((acc, f) => {
      const fId = f.requester_id === userId ? f.target_id : f.requester_id;
      return acc + (fId ? convoMeta[fId]?.unreadCount || 0 : 0);
    }, 0);
  }, [sortedFriends, convoMeta, userId]);

  const filteredFriends = useMemo(() => {
    const q = conversationQuery.trim().toLowerCase();
    if (!q) return sortedFriends;
    return sortedFriends.filter((f) => {
      const fName = (getFriendName(f) || "").toLowerCase();
      const fId = f.requester_id === userId ? f.target_id : f.requester_id;
      const snippet = (fId ? convoMeta[fId]?.lastMessageText || "" : "").toLowerCase();
      return fName.includes(q) || snippet.includes(q);
    });
  }, [sortedFriends, conversationQuery, getFriendName, convoMeta, userId]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-md p-0 md:p-4 overflow-hidden">
      <div
        className={`w-full h-full md:h-[86vh] max-h-full md:max-h-[86vh] rounded-none md:rounded-[28px] shadow-2xl flex flex-col md:flex-row relative overflow-hidden transition-all duration-300 min-h-0 ${
          isWide ? "max-w-full md:max-w-[95vw]" : "max-w-5xl"
        }`}
        style={{ backgroundColor: "var(--m-surface)", color: "var(--m-text)", border: "1px solid var(--m-border)" }}
      >
        {pushStatusMessage && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-emerald-600/95 text-white text-xs font-medium shadow-xl backdrop-blur-md flex items-center gap-2 animate-in fade-in slide-in-from-top duration-200">
            <span>{pushStatusMessage}</span>
          </div>
        )}

        {/* Left Sidebar: Conversations */}
        <div
          className={`w-full md:w-80 flex-col border-r-0 md:border-r h-full max-h-full min-h-0 overflow-hidden shrink-0 ${
            activeFriend ? "hidden md:flex" : "flex"
          }`}
          style={{ borderColor: "var(--m-border-light)", backgroundColor: "var(--m-surface-solid)" }}
        >
          <div className="px-4 pt-4 pb-3 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <h3 className="font-bold font-[Roboto_Slab] text-lg truncate" style={{ color: "var(--m-text-heading)" }}>
                Messages
              </h3>
              {totalUnread > 0 && (
                <span
                  className="px-2 py-0.5 rounded-full text-[10px] font-bold tabular-nums shrink-0"
                  style={{ backgroundColor: "var(--m-primary)", color: "var(--m-primary-text)" }}
                >
                  {totalUnread > 99 ? "99+" : totalUnread}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <span className="text-[11px] font-medium opacity-55 truncate max-w-[110px] hidden sm:inline">
                {userNameDisplay}
              </span>
              <button
                onClick={onClose}
                className="md:hidden p-2 -mr-2 rounded-full hover:bg-black/5 dark:hover:bg-white/10 transition shrink-0 cursor-pointer"
                aria-label="Close messages"
              >
                <X size={19} />
              </button>
            </div>
          </div>

          {/* Search Conversations */}
          <div className="px-3 pb-3 border-b shrink-0" style={{ borderColor: "var(--m-border-light)" }}>
            <div className="relative flex items-center">
              <Search size={14} className="absolute left-3 opacity-45 pointer-events-none" />
              <input
                type="text"
                value={conversationQuery}
                onChange={(e) => setConversationQuery(e.target.value)}
                placeholder="Search conversations..."
                className="w-full rounded-full pl-8 pr-7 py-2 text-xs focus:outline-none focus:ring-2 transition"
                style={{
                  backgroundColor: "var(--m-surface-alt)",
                  border: "1px solid var(--m-border-light)",
                  color: "var(--m-text)",
                }}
              />
              {conversationQuery && (
                <button
                  type="button"
                  onClick={() => setConversationQuery("")}
                  className="absolute right-2.5 p-0.5 rounded-full opacity-55 hover:opacity-100 cursor-pointer"
                  aria-label="Clear search"
                >
                  <X size={12} />
                </button>
              )}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto custom-scrollbar p-2.5 space-y-1">
            {filteredFriends.length === 0 ? (
              <div className="text-center px-3 py-10 opacity-60">
                <p className="text-xs font-semibold">
                  {conversationQuery ? "No matching conversations" : "No friends yet"}
                </p>
                <p className="text-[11px] mt-1 opacity-75">
                  {conversationQuery ? "Try a different name or keyword." : "Add friends from the Dashboard to start chatting."}
                </p>
              </div>
            ) : (
              filteredFriends.map((f) => {
                const friendId = f.requester_id === userId ? f.target_id : f.requester_id;
                const friendName = getFriendName(f);
                const friendProfile =
                  (friendId && profiles[friendId]) ||
                  (friendName && (profiles[friendName] || profiles[friendName.toLowerCase()])) ||
                  (f.target_identifier && (profiles[f.target_identifier] || profiles[f.target_identifier.toLowerCase()])) ||
                  (f.requester_identifier && (profiles[f.requester_identifier] || profiles[f.requester_identifier.toLowerCase()])) ||
                  null;
                const isActive = activeFriend?.id === f.id;
                const meta = friendId ? convoMeta[friendId] : null;
                const unreadCount = meta?.unreadCount || 0;

                return (
                  <button
                    key={f.id}
                    onClick={() => handleSelectFriend(f)}
                    className={`w-full flex items-center gap-3 p-2.5 rounded-2xl transition-all relative text-left group cursor-pointer ${
                      isActive ? "shadow-xs" : "hover:bg-black/[0.035] dark:hover:bg-white/[0.04]"
                    }`}
                    style={{
                      backgroundColor: isActive ? "var(--m-surface-alt)" : "transparent",
                      border: isActive ? "1px solid var(--m-border-light)" : "1px solid transparent",
                    }}
                  >
                    <div className="relative shrink-0">
                      {friendProfile?.image_url ? (
                        <img
                          src={friendProfile.image_url}
                          alt={friendName || ""}
                          className="size-10 rounded-full object-cover shrink-0"
                          style={{ border: "1px solid var(--m-border-light)" }}
                        />
                      ) : (
                        <div
                          className="size-10 rounded-full flex items-center justify-center text-sm font-bold shrink-0"
                          style={{
                            backgroundColor: "var(--m-bg)",
                            color: "var(--m-text-heading)",
                            border: "1px solid var(--m-border-light)",
                          }}
                        >
                          {friendName?.charAt(0).toUpperCase()}
                        </div>
                      )}
                      {unreadCount > 0 && !isActive && (
                        <span
                          className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full border-2"
                          style={{ backgroundColor: "#3b82f6", borderColor: "var(--m-surface-solid)" }}
                        />
                      )}
                    </div>

                    <div className="text-left flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1.5">
                        <p
                          className={`text-[13px] truncate ${unreadCount > 0 ? "font-bold" : "font-semibold"}`}
                          style={{ color: "var(--m-text-heading)" }}
                        >
                          {friendName}
                        </p>
                        {meta?.lastMessageAt && (
                          <span className="text-[10px] font-mono tabular-nums shrink-0 opacity-50">
                            {formatChatTime(meta.lastMessageAt)}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-2 mt-0.5">
                        <p
                          className={`text-xs truncate ${unreadCount > 0 ? "font-semibold" : "opacity-60"}`}
                          style={{ color: unreadCount > 0 ? "#3b82f6" : "var(--m-text)" }}
                        >
                          {unreadCount > 0
                            ? `${unreadCount} ${unreadCount === 1 ? "new message" : "new messages"}`
                            : meta?.lastMessageText || "No messages yet"}
                        </p>

                        {unreadCount > 0 && (
                          <span
                            className="min-w-[18px] h-[18px] px-1.5 rounded-full text-[10px] font-bold flex items-center justify-center tabular-nums shrink-0"
                            style={{ backgroundColor: "var(--m-primary)", color: "var(--m-primary-text)" }}
                            title={`${unreadCount} unread message${unreadCount > 1 ? "s" : ""}`}
                          >
                            {unreadCount > 99 ? "99+" : unreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Area: Active Conversation */}
        <div
          onPaste={handlePaste}
          onDragEnter={handleDragEnter}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={`flex-1 flex flex-col relative w-full md:w-auto min-w-0 min-h-0 h-full max-h-full overflow-hidden ${
            !activeFriend ? "hidden md:flex" : "flex"
          }`}
          style={{ backgroundColor: "var(--m-bg)", minHeight: 0 }}
        >
          {isDragging && (
            <div className="absolute inset-0 z-50 flex flex-col items-center justify-center p-6 text-center bg-black/80 backdrop-blur-md border-2 border-dashed border-blue-400 animate-in fade-in duration-150 pointer-events-none">
              <UploadCloud size={36} className="text-blue-400 mb-2 animate-bounce" />
              <h4 className="text-base font-bold text-white">Drop file to attach</h4>
              <p className="text-xs text-blue-200 mt-1">Supports images, PDFs, notes, and documents</p>
            </div>
          )}

          {/* Frosted Conversation Header */}
          <div
            className="flex flex-col min-w-0 shrink-0 select-none backdrop-blur-md z-10"
            style={{
              backgroundColor: "color-mix(in srgb, var(--m-surface-solid) 88%, transparent)",
              borderBottom: "1px solid var(--m-border-light)",
            }}
          >
            <div className="px-3.5 py-3 sm:px-5 sm:py-3.5 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => setActiveFriend(null)}
                  className="md:hidden p-1.5 -ml-1 rounded-full hover:bg-black/5 dark:hover:bg-white/10 transition shrink-0 cursor-pointer"
                  title="Back to conversations"
                  aria-label="Back to conversations"
                >
                  <ArrowLeft size={19} />
                </button>
                {activeFriend ? (
                  <>
                    {(() => {
                      const friendId = activeFriend.requester_id === userId ? activeFriend.target_id : activeFriend.requester_id;
                      const friendProfile =
                        (friendId && profiles[friendId]) ||
                        (activeFriendName && (profiles[activeFriendName] || profiles[activeFriendName.toLowerCase()])) ||
                        (activeFriend.target_identifier && (profiles[activeFriend.target_identifier] || profiles[activeFriend.target_identifier.toLowerCase()])) ||
                        (activeFriend.requester_identifier && (profiles[activeFriend.requester_identifier] || profiles[activeFriend.requester_identifier.toLowerCase()])) ||
                        null;
                      return friendProfile?.image_url ? (
                        <img
                          src={friendProfile.image_url}
                          alt={activeFriendName}
                          className="size-9 sm:size-10 rounded-full object-cover shadow-xs shrink-0"
                          style={{ border: "1px solid var(--m-border-light)" }}
                        />
                      ) : (
                        <div
                          className="size-9 sm:size-10 rounded-full flex items-center justify-center text-sm sm:text-base font-bold shadow-xs shrink-0"
                          style={{ backgroundColor: "var(--m-surface-alt)", border: "1px solid var(--m-border-light)" }}
                        >
                          {activeFriendName.charAt(0).toUpperCase()}
                        </div>
                      );
                    })()}
                    <div className="min-w-0">
                      <h3 className="font-bold font-[Roboto_Slab] text-sm sm:text-base truncate leading-tight" style={{ color: "var(--m-text-heading)" }}>
                        {activeFriendName}
                      </h3>
                      <p className="text-[11px] leading-tight mt-0.5 flex items-center gap-1.5">
                        {isFriendTyping ? (
                          <span className="text-emerald-500 font-semibold">typing...</span>
                        ) : (
                          <span className="opacity-55">Direct message</span>
                        )}
                      </p>
                    </div>
                  </>
                ) : (
                  <h3 className="font-bold font-[Roboto_Slab] text-sm sm:text-base opacity-60 truncate">
                    Select a conversation
                  </h3>
                )}
              </div>

              <div className="flex items-center gap-1 shrink-0 ml-2">
                {activeFriend && onStartCall && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        const friendId = activeFriend.requester_id === userId ? activeFriend.target_id : activeFriend.requester_id;
                        const friendProfile = friendId ? profiles[friendId] : null;
                        onStartCall(friendId, activeFriendName, friendProfile?.image_url, "audio");
                      }}
                      className="size-8 sm:size-9 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 transition opacity-75 hover:opacity-100 hover:text-emerald-500 cursor-pointer"
                      title={`Start Voice Call with ${activeFriendName}`}
                      aria-label="Voice Call"
                    >
                      <Phone size={16} />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const friendId = activeFriend.requester_id === userId ? activeFriend.target_id : activeFriend.requester_id;
                        const friendProfile = friendId ? profiles[friendId] : null;
                        onStartCall(friendId, activeFriendName, friendProfile?.image_url, "video");
                      }}
                      className="size-8 sm:size-9 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 transition opacity-75 hover:opacity-100 hover:text-blue-500 cursor-pointer"
                      title={`Start Video Call with ${activeFriendName}`}
                      aria-label="Video Call"
                    >
                      <Video size={16} />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={handleToggleNotification}
                  className={`size-8 sm:size-9 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 transition relative cursor-pointer ${
                    !isMuted && notifPermission === "granted" ? "opacity-100" : "opacity-60 hover:opacity-100"
                  }`}
                  title={
                    !isMuted && notifPermission === "granted"
                      ? "Notifications active • Click to mute"
                      : "Notifications muted • Click to unmute"
                  }
                  aria-label={!isMuted && notifPermission === "granted" ? "Mute Notifications" : "Unmute Notifications"}
                >
                  {!isMuted && notifPermission === "granted" ? (
                    <span className="relative flex items-center justify-center">
                      <Bell size={16} className="text-emerald-500" />
                      <span className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-emerald-500 ring-2 ring-[var(--m-surface-solid)]" />
                    </span>
                  ) : (
                    <BellOff size={16} className="text-zinc-400" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setIsWide(!isWide)}
                  className="hidden md:flex size-8 sm:size-9 rounded-full items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 transition opacity-70 hover:opacity-100 cursor-pointer"
                  aria-label={isWide ? "Restore chat width" : "Expand chat width"}
                >
                  {isWide ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="size-8 sm:size-9 -mr-1 md:mr-0 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 transition opacity-70 hover:opacity-100 shrink-0 cursor-pointer"
                  title="Close"
                  aria-label="Close"
                >
                  <X size={18} />
                </button>
              </div>
            </div>
          </div>

          {/* Chat Messages */}
          <div
            ref={messagesContainerRef}
            onScroll={handleContainerScroll}
            className="flex-1 overflow-y-auto overflow-x-hidden custom-scrollbar px-3 py-3 sm:px-5 sm:py-4 flex flex-col gap-1.5 min-h-0 min-w-0 relative select-text"
            style={{
              WebkitOverflowScrolling: "touch",
              overscrollBehaviorY: "contain",
              minHeight: 0,
              flex: "1 1 0%",
            }}
          >
            {!activeFriend ? (
              <div className="h-full flex flex-col items-center justify-center opacity-55 gap-3 text-center px-6">
                <div
                  className="size-14 rounded-2xl flex items-center justify-center"
                  style={{ backgroundColor: "var(--m-surface-solid)", border: "1px solid var(--m-border-light)" }}
                >
                  <MessageCircle size={26} strokeWidth={1.6} />
                </div>
                <div>
                  <p className="text-sm font-bold" style={{ color: "var(--m-text-heading)" }}>Your Messages</p>
                  <p className="text-xs opacity-75 mt-1">Select a conversation on the left to chat, share files, or send a voice note.</p>
                </div>
              </div>
            ) : loadingMessages ? (
              <div className="h-full flex items-center justify-center opacity-60">
                <div className="flex items-center gap-2 text-xs font-semibold">
                  <Loader2 size={15} className="animate-spin" />
                  <span>Loading conversation...</span>
                </div>
              </div>
            ) : messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center opacity-55 gap-1.5 text-center">
                <p className="text-xs font-bold">No messages yet</p>
                <p className="text-[11px]">Say hello or hold the mic button to send a voice note.</p>
              </div>
            ) : (
              messages.map((msg, idx) => {
                const isMe = msg.sender_id === userId;
                const isMenuOpen = menuOpenId === msg.id;

                const currentDateKey = getMessageDateKey(msg.created_at);
                const prevMsg = idx > 0 ? messages[idx - 1] : null;
                const prevDateKey = prevMsg ? getMessageDateKey(prevMsg.created_at) : null;
                const showDateDivider = Boolean(currentDateKey && currentDateKey !== prevDateKey);
                const isPrevSameSender = !showDateDivider && prevMsg?.sender_id === msg.sender_id;

                const nextMsg = idx < messages.length - 1 ? messages[idx + 1] : null;
                const isNextSameSender = nextMsg?.sender_id === msg.sender_id && getMessageDateKey(nextMsg.created_at) === currentDateKey;

                const friendId = activeFriend.requester_id === userId ? activeFriend.target_id : activeFriend.requester_id;
                const friendProfile = friendId ? profiles[friendId] : null;

                return (
                  <div key={msg.id} className={`w-full flex flex-col ${isPrevSameSender ? "mt-0" : "mt-2"}`}>
                    {/* Hairline Date Divider */}
                    {showDateDivider && (
                      <div className="flex items-center gap-3 my-3 select-none">
                        <div className="flex-1 h-px" style={{ backgroundColor: "var(--m-border-light)" }} />
                        <span className="text-[10px] font-semibold px-2.5 py-0.5 rounded-full opacity-55 uppercase tracking-wider">
                          {formatMessageDateDivider(msg.created_at)}
                        </span>
                        <div className="flex-1 h-px" style={{ backgroundColor: "var(--m-border-light)" }} />
                      </div>
                    )}

                    {/* Message Row */}
                    <div
                      className={`w-full flex ${isMe ? "justify-end" : "justify-start"} items-end gap-1.5 sm:gap-2 group relative`}
                    >
                      {/* Incoming Friend Avatar (shown on received messages) */}
                      {!isMe && (
                        <div 
                          className={`size-7 sm:size-8 rounded-full shrink-0 mb-0.5 select-none overflow-hidden flex items-center justify-center text-xs font-bold shadow-xs border ${
                            isNextSameSender ? 'opacity-0 pointer-events-none' : 'opacity-100'
                          }`}
                          style={{ 
                            backgroundColor: "var(--m-surface-alt)", 
                            color: "var(--m-text)", 
                            borderColor: "var(--m-border-light)" 
                          }}
                          title={activeFriendName}
                        >
                          {friendProfile?.image_url ? (
                            <img src={friendProfile.image_url} alt={activeFriendName} className="size-full object-cover" />
                          ) : (
                            activeFriendName?.charAt(0).toUpperCase()
                          )}
                        </div>
                      )}

                      {/* Action Menu Trigger (for My Messages: left of bubble) */}
                      {isMe && (
                        <div className={`relative shrink-0 mb-1 transition-opacity duration-150 ${isMenuOpen ? 'opacity-100' : 'opacity-0 sm:group-hover:opacity-100'}`}>
                          <button 
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setMenuOpenId(isMenuOpen ? null : msg.id);
                            }}
                            className="p-1 rounded-full hover:bg-black/10 dark:hover:bg-white/10 transition opacity-50 hover:opacity-100 cursor-pointer"
                            title="Message options"
                          >
                            <MoreHorizontal size={14} />
                          </button>

                          {isMenuOpen && (
                            <>
                              <div 
                                className="fixed inset-0 z-40 cursor-default" 
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setMenuOpenId(null);
                                }} 
                              />
                              <div 
                                className="absolute right-0 bottom-full mb-1 z-50 rounded-xl shadow-xl border p-1 w-36 sm:w-40 overflow-hidden animate-in fade-in zoom-in-95 duration-150" 
                                style={{ backgroundColor: "var(--m-surface-solid)", borderColor: "var(--m-border)" }}
                              >
                                <button 
                                  type="button"
                                  onClick={() => handleDeleteForEveryone(msg.id)} 
                                  className="w-full flex items-center gap-2 p-2 text-xs font-bold text-red-500 hover:bg-red-500/10 rounded-lg transition text-left cursor-pointer"
                                >
                                  <Trash2 size={13} className="shrink-0" /> 
                                  <span>Delete for all</span>
                                </button>
                                <button 
                                  type="button"
                                  onClick={() => handleDeleteForMe(msg.id, isMe)} 
                                  className="w-full flex items-center gap-2 p-2 text-xs font-bold hover:bg-black/5 dark:hover:bg-white/5 rounded-lg transition text-left cursor-pointer" 
                                  style={{ color: "var(--m-text)" }}
                                >
                                  <EyeOff size={13} className="shrink-0" /> 
                                  <span>Delete for me</span>
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      )}

                      {/* The Message Bubble */}
                      <div 
                        className={`rounded-2xl px-3.5 py-2 sm:px-4 sm:py-2.5 text-xs sm:text-sm shadow-xs flex flex-col gap-1.5 w-fit max-w-[85%] sm:max-w-[78%] md:max-w-[70%] break-words [overflow-wrap:anywhere] ${
                          isMe 
                            ? (isNextSameSender ? 'rounded-br-md' : 'rounded-br-xs') 
                            : (isNextSameSender ? 'rounded-bl-md' : 'rounded-bl-xs')
                        }`}
                        style={{ 
                          backgroundColor: isMe ? "var(--m-primary)" : "var(--m-surface-solid)", 
                          color: isMe ? "var(--m-primary-text)" : "var(--m-text)",
                          border: isMe ? "none" : "1px solid var(--m-border)"
                        }}
                      >
                        {msg.file_url && (
                          (() => {
                            const isAudio = Boolean(
                              msg.file_type?.startsWith('audio/') ||
                              msg.file_name?.startsWith('voice_note_') ||
                              msg.file_name?.endsWith('.webm') ||
                              msg.file_name?.endsWith('.ogg') ||
                              msg.file_name?.endsWith('.mp3') ||
                              msg.file_name?.endsWith('.wav') ||
                              msg.file_name?.endsWith('.m4a')
                            );

                            if (isAudio) {
                              return (
                                <VoiceMessagePlayer
                                  audioUrl={msg.file_url}
                                  isMe={isMe}
                                  createdAt={msg.created_at}
                                />
                              );
                            }

                            if (msg.file_type?.startsWith('image/')) {
                              return (
                                <a href={msg.file_url} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-xl">
                                  <img 
                                    src={msg.file_url} 
                                    alt="Attachment" 
                                    className="max-w-full rounded-xl object-contain max-h-60 sm:max-h-72 cursor-pointer transition hover:opacity-95"
                                    onLoad={() => {
                                      if (messagesContainerRef.current && (isNearBottomRef.current || isInitialLoadRef.current)) {
                                        messagesContainerRef.current.scrollTop = messagesContainerRef.current.scrollHeight;
                                      }
                                    }} 
                                  />
                                </a>
                              );
                            }

                            return (
                              <a 
                                href={msg.file_url} 
                                target="_blank" 
                                rel="noreferrer"
                                className="flex items-center gap-2.5 p-2 sm:p-2.5 rounded-xl transition hover:opacity-85 max-w-full overflow-hidden"
                                style={{ 
                                  backgroundColor: isMe ? "rgba(0,0,0,0.22)" : "var(--m-surface-alt)", 
                                  color: "inherit",
                                  border: isMe ? "1px solid rgba(255,255,255,0.2)" : "1px solid var(--m-border)"
                                }}
                              >
                                <FileIcon size={16} className="shrink-0" />
                                <span className="text-xs font-semibold truncate flex-1 min-w-0">{msg.file_name}</span>
                                <Download size={14} className="shrink-0 opacity-70" />
                              </a>
                            );
                          })()
                        )}

                        {msg.content && (
                          <ChatMessageContent
                            content={msg.content}
                            isMe={isMe}
                            createdAt={msg.created_at}
                          />
                        )}

                        {/* Fallback timestamp for attachment-only messages */}
                        {!msg.content && msg.created_at && (
                          <div className="text-[10px] self-end mt-0.5 opacity-65 font-medium select-none tracking-tight leading-none">
                            {formatMessageTime(msg.created_at)}
                          </div>
                        )}
                      </div>

                      {/* Action Menu Trigger (for Friend Messages: right of bubble) */}
                      {!isMe && (
                        <div className={`relative shrink-0 mb-1 transition-opacity duration-150 ${isMenuOpen ? 'opacity-100' : 'opacity-0 sm:group-hover:opacity-100'}`}>
                          <button 
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setMenuOpenId(isMenuOpen ? null : msg.id);
                            }}
                            className="p-1 rounded-full hover:bg-black/10 dark:hover:bg-white/10 transition opacity-50 hover:opacity-100 cursor-pointer"
                            title="Message options"
                          >
                            <MoreHorizontal size={14} />
                          </button>

                          {isMenuOpen && (
                            <>
                              <div 
                                className="fixed inset-0 z-40 cursor-default" 
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setMenuOpenId(null);
                                }} 
                              />
                              <div 
                                className="absolute left-0 bottom-full mb-1 z-50 rounded-xl shadow-xl border p-1 w-32 overflow-hidden animate-in fade-in zoom-in-95 duration-150" 
                                style={{ backgroundColor: "var(--m-surface-solid)", borderColor: "var(--m-border)" }}
                              >
                                <button 
                                  type="button"
                                  onClick={() => handleDeleteForMe(msg.id, isMe)} 
                                  className="w-full flex items-center gap-2 p-2 text-xs font-bold hover:bg-black/5 dark:hover:bg-white/5 rounded-lg transition text-left cursor-pointer" 
                                  style={{ color: "var(--m-text)" }}
                                >
                                  <EyeOff size={13} className="shrink-0" /> 
                                  <span>Delete for me</span>
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}

            {/* Instagram-style 3-dots Typing Indicator */}
            {isFriendTyping && (
              <div className="w-full flex justify-start items-end gap-1.5 sm:gap-2 animate-in fade-in slide-in-from-bottom-1 duration-200">
                {(() => {
                  const friendProfile = activeFriend ? getFriendProfile(activeFriend) : null;
                  return (
                    <div 
                      className="size-7 sm:size-8 rounded-full border flex items-center justify-center font-bold text-xs shrink-0 overflow-hidden shadow-xs select-none" 
                      style={{ 
                        backgroundColor: "var(--m-surface-alt)", 
                        color: "var(--m-text)", 
                        borderColor: "var(--m-border-light)" 
                      }}
                      title={activeFriendName}
                    >
                      {friendProfile?.image_url ? (
                        <img src={friendProfile.image_url} alt={activeFriendName} className="size-full object-cover" />
                      ) : (
                        activeFriendName?.charAt(0).toUpperCase()
                      )}
                    </div>
                  );
                })()}

                <div 
                  className="rounded-2xl rounded-bl-xs px-3.5 py-2.5 sm:px-4 sm:py-3 shadow-xs flex items-center gap-1.5 w-fit border"
                  style={{ 
                    backgroundColor: "var(--m-surface-solid)", 
                    borderColor: "var(--m-border)" 
                  }}
                  title={`${activeFriendName} is typing...`}
                >
                  <span className="size-1.5 sm:size-2 rounded-full bg-current opacity-70 animate-bounce [animation-delay:-0.32s]" style={{ color: "var(--m-text)" }} />
                  <span className="size-1.5 sm:size-2 rounded-full bg-current opacity-70 animate-bounce [animation-delay:-0.16s]" style={{ color: "var(--m-text)" }} />
                  <span className="size-1.5 sm:size-2 rounded-full bg-current opacity-70 animate-bounce" style={{ color: "var(--m-text)" }} />
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Floating Scroll-to-Latest Button */}
          {activeFriend && showScrollBottom && (
            <button
              type="button"
              onClick={() => scrollToBottom(true)}
              className="absolute right-4 sm:right-6 bottom-20 sm:bottom-24 z-30 size-9 rounded-full shadow-lg flex items-center justify-center backdrop-blur-md transition-transform hover:scale-105 active:scale-95 cursor-pointer animate-in fade-in zoom-in-95 duration-150"
              style={{
                backgroundColor: "var(--m-surface-solid)",
                border: "1px solid var(--m-border)",
                color: "var(--m-text-heading)",
              }}
              title="Jump to latest messages"
              aria-label="Jump to latest messages"
            >
              <ArrowDown size={16} />
            </button>
          )}

          {/* Input & Bencho VoiceNote Composer */}
          {activeFriend && (
            <div
              className="p-2.5 sm:p-4 border-t flex flex-col gap-2 w-full shrink-0 z-20 pb-[max(0.75rem,env(safe-area-inset-bottom))] relative"
              style={{
                borderColor: "var(--m-border-light)",
                backgroundColor: "color-mix(in srgb, var(--m-surface-solid) 92%, transparent)",
                flexShrink: 0,
              }}
            >
              {selectedFile && (
                <div
                  className="flex items-center justify-between p-2 sm:p-2.5 rounded-2xl text-xs font-bold w-full border animate-in fade-in zoom-in-95 duration-200"
                  style={{ backgroundColor: "var(--m-surface-alt)", color: "var(--m-text)", borderColor: "var(--m-border)" }}
                >
                  <div className="flex items-center gap-2.5 overflow-hidden min-w-0">
                    {selectedFilePreviewUrl ? (
                      <img
                        src={selectedFilePreviewUrl}
                        alt="Preview"
                        className="size-10 sm:size-11 rounded-xl object-cover border shrink-0 shadow-xs"
                        style={{ borderColor: "var(--m-border)" }}
                      />
                    ) : (
                      <div
                        className="size-9 sm:size-10 rounded-xl flex items-center justify-center shrink-0"
                        style={{ backgroundColor: "var(--m-primary)", color: "var(--m-primary-text)" }}
                      >
                        <FileIcon size={17} />
                      </div>
                    )}
                    <div className="flex flex-col truncate min-w-0">
                      <span className="truncate text-xs font-bold">{selectedFile.name}</span>
                      <span className="text-[10px] opacity-60">
                        {(selectedFile.size / 1024 / 1024).toFixed(2)} MB •{" "}
                        {selectedFile.type.startsWith("image/") ? "Image ready to send" : "Document ready to send"}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedFile(null)}
                    className="p-1.5 rounded-full hover:bg-black/10 dark:hover:bg-white/10 transition shrink-0 ml-2 cursor-pointer"
                    title="Remove attachment"
                  >
                    <X size={16} />
                  </button>
                </div>
              )}

              {(() => {
                const draftUrls = extractUrls(draft);
                const activeDraftUrl = draftUrls[0] && draftUrls[0] !== dismissedDraftUrl ? draftUrls[0] : null;
                return activeDraftUrl ? (
                  <div className="w-full max-w-sm mb-1">
                    <div className="text-[10px] font-bold opacity-60 mb-1 flex items-center justify-between tracking-wide uppercase">
                      <span>Link Preview</span>
                    </div>
                    <LinkPreviewCard
                      url={activeDraftUrl}
                      compact={true}
                      onDismiss={() => setDismissedDraftUrl(activeDraftUrl)}
                    />
                  </div>
                ) : null;
              })()}

              {finderNotice && (
                <div className="flex items-center justify-between gap-2 p-2 sm:p-2.5 mb-1 rounded-2xl text-xs border border-amber-500/30 bg-amber-500/10 text-amber-300 animate-in fade-in duration-200">
                  <div className="flex items-center gap-2 truncate">
                    <span className="shrink-0 text-base">⚠️</span>
                    <span className="truncate">
                      Finder file <strong>"{finderNotice}"</strong> detected. macOS blocks direct clipboard file pasting.
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setFinderNotice(null);
                        fileInputRef.current?.click();
                      }}
                      className="px-2.5 py-1 rounded-xl bg-amber-400 hover:bg-amber-300 text-black font-bold text-[11px] transition shadow-xs cursor-pointer"
                    >
                      Browse
                    </button>
                    <button
                      type="button"
                      onClick={() => setFinderNotice(null)}
                      className="p-1 rounded-lg hover:bg-white/10 opacity-70 hover:opacity-100 transition cursor-pointer"
                      title="Dismiss"
                    >
                      <X size={14} />
                    </button>
                  </div>
                </div>
              )}

              {voicePhase !== "idle" ? (
                <div className="w-full flex flex-col items-center gap-1.5">
                  <div
                    className="vn w-full h-12 sm:h-13 rounded-full relative flex items-center overflow-hidden shadow-sm"
                    data-phase={voicePhase}
                    style={
                      {
                        "--w": "100%",
                        "--r": "9999px",
                        "--inner": "18px",
                        "--ov": "1.28",
                        "--pull": voicePull.toFixed(3),
                        backgroundColor: "var(--m-surface-alt)",
                        color: "var(--m-text-heading)",
                        border:
                          voicePull >= 1
                            ? "1px solid rgba(229, 72, 77, 0.6)"
                            : "1px solid var(--m-border)",
                      } as React.CSSProperties
                    }
                  >
                    {(voicePhase === "rec" || (voicePhase === "cancel" && !recordedClip)) && (
                      <>
                        <div
                          className="vn-in vn-rec w-full px-4 gap-3"
                          style={{ translate: `${-voicePull * VOICE_CANCEL_PX * 0.5}px 0` }}
                        >
                          <span className="vn-dot" />
                          <span className="vn-time text-xs font-mono font-bold tabular-nums">
                            {formatVoiceClock(voiceMs)}
                          </span>
                          <span className="vn-wave" style={{ "--n": VOICE_BARS } as React.CSSProperties}>
                            {Array.from({ length: VOICE_BARS }, (_, j) => {
                              const k = voiceLevels.length - VOICE_BARS + j;
                              const val = k >= 0 ? voiceLevels[k] : 0;
                              return (
                                <i
                                  key={k >= 0 ? `s-${k}` : `e-${j}`}
                                  className="vn-bar"
                                  style={{ "--l": val.toFixed(3), "--i": j } as React.CSSProperties}
                                />
                              );
                            })}
                          </span>

                          {/* Locked hands-free controls when user tapped rather than holding */}
                          {voiceLocked && voicePhase === "rec" && (
                            <div className="flex items-center gap-1.5 shrink-0 ml-1">
                              <button
                                type="button"
                                onClick={closeVoiceWithFold}
                                className="size-8 rounded-full flex items-center justify-center hover:bg-red-500/15 text-red-500 transition cursor-pointer"
                                title="Discard recording"
                                aria-label="Discard recording"
                              >
                                <Trash2 size={15} />
                              </button>
                              <button
                                type="button"
                                onClick={() => finishRecording("preview")}
                                className="size-8 rounded-full flex items-center justify-center hover:bg-black/10 dark:hover:bg-white/10 transition cursor-pointer"
                                style={{
                                  backgroundColor: "var(--m-surface-solid)",
                                  border: "1px solid var(--m-border)",
                                }}
                                title="Stop & preview voice note"
                                aria-label="Stop and preview voice note"
                              >
                                <Check size={15} />
                              </button>
                              <button
                                type="button"
                                onClick={() => finishRecording("send")}
                                disabled={isSendingVoice}
                                className="size-8 rounded-full flex items-center justify-center shadow-xs transition active:scale-95 disabled:opacity-50 cursor-pointer"
                                style={{
                                  backgroundColor: "var(--m-primary)",
                                  color: "var(--m-primary-text)",
                                }}
                                title="Send voice note"
                                aria-label="Send voice note"
                              >
                                {isSendingVoice ? (
                                  <Loader2 size={14} className="animate-spin" />
                                ) : (
                                  <Send size={14} className="translate-x-0.5" />
                                )}
                              </button>
                            </div>
                          )}
                        </div>

                        {/* Armed slide-to-cancel badge */}
                        {!voiceLocked && (
                          <span className="vn-cancel" data-on={voicePull >= 1 || undefined} aria-hidden="true">
                            <X size={15} strokeWidth={2.2} />
                          </span>
                        )}
                      </>
                    )}

                    {recordedClip && (voicePhase === "clip" || voicePhase === "cancel") && (
                      <div className="vn-in vn-clip w-full px-2 sm:px-2.5 gap-2.5">
                        <button
                          type="button"
                          onClick={toggleClipPreviewPlayback}
                          className="size-9 rounded-full flex items-center justify-center shrink-0 transition active:scale-95 cursor-pointer"
                          style={{
                            backgroundColor: "var(--m-primary)",
                            color: "var(--m-primary-text)",
                          }}
                          aria-label={isPlayingClip ? "Pause preview" : "Play preview"}
                        >
                          <PreviewPlayMark on={isPlayingClip} />
                        </button>

                        <span
                          ref={previewWaveRef}
                          className="vn-wave vn-scrub"
                          style={{ "--n": VOICE_BARS, "--prog": 0 } as React.CSSProperties}
                          onPointerDown={(e) => {
                            try {
                              e.currentTarget.setPointerCapture(e.pointerId);
                            } catch {
                              /* ignore */
                            }
                            previewScrubRef.current = true;
                            seekPreviewClip(e.clientX);
                          }}
                          onPointerMove={(e) => {
                            if (previewScrubRef.current) seekPreviewClip(e.clientX);
                          }}
                          onPointerUp={(e) => {
                            try {
                              e.currentTarget.releasePointerCapture(e.pointerId);
                            } catch {
                              /* ignore */
                            }
                            previewScrubRef.current = false;
                          }}
                          onPointerCancel={() => {
                            previewScrubRef.current = false;
                          }}
                          title="Drag across bars to scrub"
                        >
                          {resampleBars(recordedClip.raw, VOICE_BARS).map((v, i) => (
                            <i
                              key={i}
                              className="vn-bar"
                              style={{ "--l": v.toFixed(3), "--i": i } as React.CSSProperties}
                            />
                          ))}
                        </span>

                        <span ref={previewTimeRef} className="vn-time text-xs font-mono tabular-nums">
                          {formatVoiceClock(recordedClip.ms)}
                        </span>

                        <button
                          type="button"
                          onClick={closeVoiceWithFold}
                          className="size-8 rounded-full flex items-center justify-center hover:bg-red-500/15 text-red-500 transition shrink-0 cursor-pointer"
                          title="Discard voice note"
                          aria-label="Discard voice note"
                        >
                          <X size={16} strokeWidth={2.2} />
                        </button>

                        <button
                          type="button"
                          onClick={sendRecordedClip}
                          disabled={isSendingVoice}
                          className="h-9 px-3.5 rounded-full text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs transition active:scale-95 disabled:opacity-50 shrink-0 cursor-pointer"
                          style={{
                            backgroundColor: "var(--m-primary)",
                            color: "var(--m-primary-text)",
                          }}
                          title="Send voice note"
                          aria-label="Send voice note"
                        >
                          {isSendingVoice ? (
                            <Loader2 size={14} className="animate-spin" />
                          ) : (
                            <>
                              <Send size={13} className="translate-x-0.5" />
                              <span className="hidden sm:inline">Send</span>
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>

                  {voicePhase === "rec" && !voiceLocked && (
                    <span
                      className="text-[11px] font-medium select-none transition-colors"
                      style={{
                        color: voicePull >= 1 ? "#e5484d" : "var(--m-text-muted)",
                        opacity: voicePull >= 1 ? 1 : Math.max(0.2, 1 - voicePull * 0.8),
                      }}
                    >
                      {voicePull >= 1 ? "Release to cancel" : "‹ Slide left to cancel · release to preview"}
                    </span>
                  )}
                </div>
              ) : (
                <>
                  {/* Emoji Bar Drawer */}
                  {isEmojiPickerOpen && (
                    <div
                      className="w-full flex flex-col rounded-2xl border p-2 sm:p-2.5 shadow-xl animate-in fade-in slide-in-from-bottom-2 duration-150 mb-1 select-none"
                      style={{
                        backgroundColor: "var(--m-surface-solid)",
                        borderColor: "var(--m-border)",
                      }}
                    >
                      {/* Quick Emoji Bar (horizontal scrollable row) */}
                      <div className="flex items-center gap-1 overflow-x-auto custom-scrollbar pb-1.5 border-b" style={{ borderColor: "var(--m-border-light)" }}>
                        <span className="text-[10px] font-bold uppercase tracking-wider opacity-50 px-1 shrink-0">Quick</span>
                        {QUICK_EMOJIS.map((emoji) => (
                          <button
                            key={emoji}
                            type="button"
                            onClick={() => handleInsertEmoji(emoji)}
                            className="size-7 sm:size-8 rounded-lg hover:bg-black/10 dark:hover:bg-white/10 active:scale-90 transition-transform flex items-center justify-center text-base sm:text-lg shrink-0 cursor-pointer"
                            title={`Insert ${emoji}`}
                          >
                            {emoji}
                          </button>
                        ))}
                      </div>

                      {/* Category Tabs & Close Button */}
                      <div className="flex items-center justify-between gap-1 pt-1.5 pb-1">
                        <div className="flex items-center gap-1 overflow-x-auto custom-scrollbar min-w-0 flex-1">
                          {EMOJI_CATEGORIES.map((cat) => (
                            <button
                              key={cat.id}
                              type="button"
                              onClick={() => {
                                setSelectedCategory(cat.id);
                                setEmojiSearch("");
                              }}
                              className={`px-2 py-1 rounded-lg text-xs font-semibold flex items-center gap-1 transition shrink-0 cursor-pointer ${
                                selectedCategory === cat.id && !emojiSearch
                                  ? "bg-black/15 dark:bg-white/15 opacity-100"
                                  : "opacity-60 hover:opacity-100"
                              }`}
                              title={cat.name}
                            >
                              <span>{cat.icon}</span>
                              <span className="hidden sm:inline text-[11px]">{cat.name.split(" ")[0]}</span>
                            </button>
                          ))}
                        </div>

                        <button
                          type="button"
                          onClick={() => setIsEmojiPickerOpen(false)}
                          className="p-1 rounded-full hover:bg-black/10 dark:hover:bg-white/10 transition opacity-60 hover:opacity-100 shrink-0 cursor-pointer ml-1"
                          title="Close emoji bar"
                          aria-label="Close emoji bar"
                        >
                          <X size={15} />
                        </button>
                      </div>

                      {/* Search Input Box */}
                      <div className="relative my-1">
                        <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 opacity-40 pointer-events-none" />
                        <input
                          type="text"
                          value={emojiSearch}
                          onChange={(e) => setEmojiSearch(e.target.value)}
                          placeholder="Search emojis (e.g. smile, heart, fire, laugh)..."
                          className="w-full text-xs rounded-xl pl-8 pr-7 py-1.5 bg-black/5 dark:bg-white/5 border focus:outline-none focus:ring-1 focus:ring-emerald-500"
                          style={{ borderColor: "var(--m-border-light)", color: "var(--m-text)" }}
                        />
                        {emojiSearch && (
                          <button
                            type="button"
                            onClick={() => setEmojiSearch("")}
                            className="absolute right-2 top-1/2 -translate-y-1/2 text-xs opacity-60 hover:opacity-100 cursor-pointer"
                          >
                            ✕
                          </button>
                        )}
                      </div>

                      {/* Scrollable Emojis Grid */}
                      <div className="max-h-40 sm:max-h-48 overflow-y-auto custom-scrollbar p-1">
                        <div className="grid grid-cols-8 sm:grid-cols-10 gap-1">
                          {filteredEmojis.map((emoji, i) => (
                            <button
                              key={`${emoji}-${i}`}
                              type="button"
                              onClick={() => handleInsertEmoji(emoji)}
                              className="size-8 sm:size-9 rounded-lg hover:bg-black/10 dark:hover:bg-white/10 active:scale-90 transition-transform flex items-center justify-center text-lg sm:text-xl cursor-pointer"
                              title={`Insert ${emoji}`}
                            >
                              {emoji}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  <form
                    onSubmit={handleSend}
                    onPaste={handlePaste}
                    className="flex items-center gap-1.5 sm:gap-2 w-full min-w-0 rounded-full p-1 sm:p-1.5 border"
                    style={{
                      backgroundColor: "var(--m-surface-alt)",
                      borderColor: "var(--m-border-light)",
                    }}
                  >
                    <input
                      type="file"
                      ref={fileInputRef}
                      className="hidden"
                      onChange={handleFileSelect}
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="size-8 sm:size-9 rounded-full transition hover:bg-black/5 dark:hover:bg-white/10 shrink-0 flex items-center justify-center cursor-pointer opacity-75 hover:opacity-100"
                      style={{ color: "var(--m-text)" }}
                      title="Attach File (Max 25MB)"
                      aria-label="Attach File"
                    >
                      <Paperclip size={16} />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsEmojiPickerOpen((prev) => !prev);
                        setTimeout(() => scrollToBottom(true), 100);
                      }}
                      className={`size-8 sm:size-9 rounded-full transition shrink-0 flex items-center justify-center cursor-pointer ${
                        isEmojiPickerOpen
                          ? "bg-emerald-500/15 text-emerald-500"
                          : "hover:bg-black/5 dark:hover:bg-white/10 opacity-75 hover:opacity-100"
                      }`}
                      style={{ color: isEmojiPickerOpen ? "#10b981" : "var(--m-text)" }}
                      title={isEmojiPickerOpen ? "Close emoji bar" : "Add emoji"}
                      aria-label="Add emoji"
                    >
                      <Smile size={16} />
                    </button>
                    <input
                      ref={chatInputRef}
                      type="text"
                      value={draft}
                      onChange={handleInputChange}
                      onFocus={() => {
                        setTimeout(() => scrollToBottom(true), 150);
                      }}
                      onPaste={handlePaste}
                      placeholder={selectedFile ? "Add a caption..." : "Message..."}
                      className="flex-1 min-w-0 bg-transparent px-2 py-1.5 text-xs sm:text-sm focus:outline-none leading-normal"
                      style={{ color: "var(--m-text)" }}
                    />

                    {/* Bencho Hold-to-Record / Tap-to-Lock VoiceNote Trigger */}
                    {!draft.trim() && !selectedFile && (
                      <button
                        type="button"
                        onPointerDown={handleMicPointerDown}
                        onKeyDown={(e) => {
                          if ((e.key === " " || e.key === "Enter") && !e.repeat && voicePhaseRef.current === "idle") {
                            e.preventDefault();
                            voiceLockedRef.current = true;
                            setVoiceLocked(true);
                            startVoiceRecording();
                          }
                        }}
                        onContextMenu={(e) => e.preventDefault()}
                        className="h-8 sm:h-9 px-3 rounded-full transition active:scale-95 shadow-xs shrink-0 flex items-center justify-center gap-1.5 cursor-pointer touch-none select-none text-xs font-semibold"
                        style={{
                          backgroundColor: "var(--m-surface-solid)",
                          border: "1px solid var(--m-border)",
                          color: "var(--m-text-heading)",
                        }}
                        title="Hold to record (slide left to cancel) or click for hands-free"
                        aria-label="Hold to record voice message"
                      >
                        <Mic size={14} />
                        <span className="hidden sm:inline">Hold</span>
                      </button>
                    )}

                    {/* Send button */}
                    {(draft.trim() || selectedFile) && (
                      <button
                        type="submit"
                        disabled={isUploading}
                        className="rounded-full h-8 sm:h-9 px-3.5 sm:px-4 text-xs font-bold transition flex items-center justify-center gap-1.5 shadow-xs disabled:opacity-50 shrink-0 cursor-pointer active:scale-95"
                        style={{ backgroundColor: "var(--m-primary)", color: "var(--m-primary-text)" }}
                        title="Send Message"
                        aria-label="Send Message"
                      >
                        {isUploading ? (
                          <Loader2 size={15} className="animate-spin" />
                        ) : (
                          <>
                            <Send size={14} className="translate-x-0.5 sm:hidden" />
                            <span className="hidden sm:inline">Send</span>
                          </>
                        )}
                      </button>
                    )}
                  </form>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
