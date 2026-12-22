// Every icon in the app comes from Hugeicons through this file, so screens
// import a short name (Home, Search, ...) and the icon set is chosen in one place.
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import {
  Activity01Icon,
  Add01Icon,
  Alert02Icon,
  AlertCircleIcon,
  AlertDiamondIcon,
  Archive02Icon,
  ArrowDataTransferHorizontalIcon,
  ArrowDown01Icon,
  ArrowDown02Icon,
  ArrowLeft02Icon,
  ArrowRight01Icon,
  ArrowRight02Icon,
  ArrowTurnBackwardIcon,
  ArrowUp01Icon,
  ArrowUp02Icon,
  ArrowUpRight01Icon,
  AtIcon,
  Attachment01Icon,
  BankIcon,
  BookOpen01Icon,
  BookOpen02Icon,
  Bookmark01Icon,
  Calendar03Icon,
  CallRinging01Icon,
  Cancel01Icon,
  CancelCircleIcon,
  ChartColumnIcon,
  ChartLineData01Icon,
  CheckmarkCircle02Icon,
  Clock01Icon,
  Coins01Icon,
  ComputerIcon,
  Copy01Icon,
  Copy02Icon,
  CpuIcon,
  CrownIcon,
  CubeIcon,
  CustomerSupportIcon,
  DashboardSpeed01Icon,
  DashboardSquare01Icon,
  Delete02Icon,
  Download01Icon,
  File01Icon,
  FilterHorizontalIcon,
  FilterIcon,
  FlashIcon,
  Folder01Icon,
  FolderAddIcon,
  GitBranchIcon,
  Globe02Icon,
  HardDriveIcon,
  HashtagIcon,
  HeartCheckIcon,
  HelpCircleIcon,
  Home01Icon,
  Image01Icon,
  InboxIcon,
  InformationCircleIcon,
  JusticeScale01Icon,
  KeyboardIcon,
  Layers01Icon,
  LayoutTable01Icon,
  LayoutThreeColumnIcon,
  LeftToRightListBulletIcon,
  Link01Icon,
  Loading03Icon,
  Logout03Icon,
  Menu01Icon,
  Message01Icon,
  Moon01Icon,
  Moon02Icon,
  MoreHorizontalIcon,
  Notification01Icon,
  Notification03Icon,
  PackageIcon,
  PaintBoardIcon,
  PauseIcon,
  PencilEdit02Icon,
  PinIcon,
  PlayIcon,
  PrinterIcon,
  RamMemoryIcon,
  RecordIcon,
  Rocket01Icon,
  RotateLeft01Icon,
  Route01Icon,
  ScrollIcon,
  Search01Icon,
  SecurityCheckIcon,
  SentIcon,
  ServerStack01Icon,
  Settings01Icon,
  ShutDownIcon,
  SidebarLeftIcon,
  SirenIcon,
  SmartPhone01Icon,
  SmileIcon,
  SquareLock02Icon,
  StarIcon,
  Sun03Icon,
  TableIcon,
  Tag01Icon,
  TagsIcon,
  TaskDaily01Icon,
  TaskDone01Icon,
  TestTube01Icon,
  TextAlignLeftIcon,
  ThumbsDownIcon,
  ThumbsUpIcon,
  Tick02Icon,
  Ticket01Icon,
  Ticket02Icon,
  TimelineIcon,
  Timer01Icon,
  UnfoldMoreIcon,
  UserAdd01Icon,
  UserCheck01Icon,
  UserCircleIcon,
  UserGroupIcon,
  UserIcon,
  UserRemove01Icon,
  ViewIcon,
  ViewOffSlashIcon,
  WorkflowSquare03Icon,
  Xls01Icon,
} from "@hugeicons/core-free-icons";
import { type SVGProps } from "react";

type IconProps = Omit<SVGProps<SVGSVGElement>, "ref"> & { size?: number | string; strokeWidth?: number };
export type IconType = (props: IconProps) => React.JSX.Element;

// Callers pass stroke widths on a 2-based scale; Hugeicons are drawn for 1.5.
const make =
  (icon: IconSvgElement): IconType =>
  ({ size = 24, strokeWidth = 2, ...rest }) => (
    <HugeiconsIcon icon={icon} size={size} strokeWidth={strokeWidth * 0.75} aria-hidden="true" {...rest} />
  );

export const Activity = make(Activity01Icon);
export const AlertCircle = make(AlertCircleIcon);
export const AlignLeft = make(TextAlignLeftIcon);
export const Archive = make(Archive02Icon);
export const ArrowDown = make(ArrowDown02Icon);
export const ArrowLeft = make(ArrowLeft02Icon);
export const ArrowLeftRight = make(ArrowDataTransferHorizontalIcon);
export const ArrowRight = make(ArrowRight02Icon);
export const ArrowUp = make(ArrowUp02Icon);
export const ArrowUpRight = make(ArrowUpRight01Icon);
export const AtSign = make(AtIcon);
export const Bell = make(Notification01Icon);
export const BellRing = make(Notification03Icon);
export const BookOpen = make(BookOpen01Icon);
export const BookOpenCheck = make(BookOpen02Icon);
export const Bookmark = make(Bookmark01Icon);
export const Boxes = make(CubeIcon);
export const CalendarDays = make(Calendar03Icon);
export const ChartColumn = make(ChartColumnIcon);
export const Check = make(Tick02Icon);
export const ChevronDown = make(ArrowDown01Icon);
export const ChevronRight = make(ArrowRight01Icon);
export const ChevronUp = make(ArrowUp01Icon);
export const ChevronsUpDown = make(UnfoldMoreIcon);
export const CircleAlert = make(AlertCircleIcon);
export const CircleCheck = make(CheckmarkCircle02Icon);
export const CircleDot = make(RecordIcon);
export const CircleHelp = make(HelpCircleIcon);
export const CircleUser = make(UserCircleIcon);
export const CircleX = make(CancelCircleIcon);
export const ClipboardList = make(TaskDaily01Icon);
export const Clock3 = make(Clock01Icon);
export const Columns3 = make(LayoutThreeColumnIcon);
export const Copy = make(Copy01Icon);
export const CopyPlus = make(Copy02Icon);
export const Cpu = make(CpuIcon);
export const Crown = make(CrownIcon);
export const Download = make(Download01Icon);
export const Eye = make(ViewIcon);
export const EyeOff = make(ViewOffSlashIcon);
export const FileImage = make(Image01Icon);
export const FileSpreadsheet = make(Xls01Icon);
export const FileText = make(File01Icon);
export const Filter = make(FilterIcon);
export const FlaskConical = make(TestTube01Icon);
export const Folder = make(Folder01Icon);
export const FolderPlus = make(FolderAddIcon);
export const Gauge = make(DashboardSpeed01Icon);
export const GitBranch = make(GitBranchIcon);
export const Globe = make(Globe02Icon);
export const HandCoins = make(Coins01Icon);
export const HardDrive = make(HardDriveIcon);
export const Hash = make(HashtagIcon);
export const HeartPulse = make(HeartCheckIcon);
export const Home = make(Home01Icon);
export const Inbox = make(InboxIcon);
export const Info = make(InformationCircleIcon);
export const Keyboard = make(KeyboardIcon);
export const Landmark = make(BankIcon);
export const Layers = make(Layers01Icon);
export const LayoutDashboard = make(DashboardSquare01Icon);
export const LifeBuoy = make(CustomerSupportIcon);
export const LineChart = make(ChartLineData01Icon);
export const Link2 = make(Link01Icon);
export const List = make(LeftToRightListBulletIcon);
export const ListChecks = make(TaskDone01Icon);
export const LoaderCircle = make(Loading03Icon);
export const Lock = make(SquareLock02Icon);
export const LogOut = make(Logout03Icon);
export const MemoryStick = make(RamMemoryIcon);
export const Menu = make(Menu01Icon);
export const MessageSquare = make(Message01Icon);
export const Monitor = make(ComputerIcon);
export const Moon = make(Moon02Icon);
export const MoonStar = make(Moon01Icon);
export const MoreHorizontal = make(MoreHorizontalIcon);
export const OctagonAlert = make(AlertDiamondIcon);
export const Package = make(PackageIcon);
export const Palette = make(PaintBoardIcon);
export const PanelLeft = make(SidebarLeftIcon);
export const Paperclip = make(Attachment01Icon);
export const Pause = make(PauseIcon);
export const Pencil = make(PencilEdit02Icon);
export const PhoneCall = make(CallRinging01Icon);
export const Pin = make(PinIcon);
export const Play = make(PlayIcon);
export const Plus = make(Add01Icon);
export const Power = make(ShutDownIcon);
export const Printer = make(PrinterIcon);
export const Rocket = make(Rocket01Icon);
export const RotateCcw = make(RotateLeft01Icon);
export const Route = make(Route01Icon);
export const Scale = make(JusticeScale01Icon);
export const ScrollText = make(ScrollIcon);
export const Search = make(Search01Icon);
export const SendHorizontal = make(SentIcon);
export const Server = make(ServerStack01Icon);
export const Settings = make(Settings01Icon);
export const ShieldCheck = make(SecurityCheckIcon);
export const Siren = make(SirenIcon);
export const SlidersHorizontal = make(FilterHorizontalIcon);
export const Smartphone = make(SmartPhone01Icon);
export const Smile = make(SmileIcon);
export const Star = make(StarIcon);
export const Sun = make(Sun03Icon);
export const Table = make(TableIcon);
export const Table2 = make(LayoutTable01Icon);
export const Tag = make(Tag01Icon);
export const Tags = make(TagsIcon);
export const ThumbsDown = make(ThumbsDownIcon);
export const ThumbsUp = make(ThumbsUpIcon);
export const Ticket = make(Ticket01Icon);
export const TicketCheck = make(Ticket02Icon);
export const Timeline = make(TimelineIcon);
export const Timer = make(Timer01Icon);
export const Trash2 = make(Delete02Icon);
export const TriangleAlert = make(Alert02Icon);
export const Undo2 = make(ArrowTurnBackwardIcon);
export const UserCheck = make(UserCheck01Icon);
export const UserPlus = make(UserAdd01Icon);
export const UserRound = make(UserIcon);
export const UserX = make(UserRemove01Icon);
export const Users = make(UserGroupIcon);
export const Workflow = make(WorkflowSquare03Icon);
export const X = make(Cancel01Icon);
export const Zap = make(FlashIcon);
