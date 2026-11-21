import { writeFile } from 'node:fs/promises';
import path from 'node:path';

// Palette and constants
const S1 = {
  name: "方案一：古典旅行印章与雕版手绘风 (Vintage Travel Stamp & Engraving)",
  id: "style1",
  theme: "古典手绘 / 邮印雕版 / 羊皮纸质感",
  desc: "以古典航海图、复古海关邮政印章与铜版画插图为灵感。暖米白羊皮纸基底，双重暗红与深褐雕版边框，细腻的罗盘风向标、手绘复古营车与手迹印泥感，带来浓郁的19世纪环球探险桌游仪式感。",
  bg: "#faf5ea",
  border: "#8c6d48",
};

const S2 = {
  name: "方案二：微立体金属浮雕与珐琅徽章风 (Tabletop Relief & Enamel Badges)",
  id: "style2",
  theme: "铸铜浮雕 / 景泰蓝珐琅 / 微质感厚度",
  desc: "实体高级桌游的微缩模型工艺。下凹式硬币槽位（Sunken relief），带有铣齿轮廓的黄铜/古铜浮雕边框，内嵌宝石级珐琅彩漆（祖母绿、绯红、孔雀蓝、琥珀金），光影凹凸分明，极具实物把玩质感。",
  bg: "#161b22",
  border: "#c5a059",
};

const S3 = {
  name: "方案三：现代航空护照与极简标牌风 (Aero-Passport & Minimal Signage)",
  id: "style3",
  theme: "现代航站楼 / 极简导视 / 国际通用符号",
  desc: "源自现代国际机场导视系统（Airport Wayfinding）。高对比度白底与深灰石板底，搭配起飞跑道、标准P字停车牌、警示三角标与旅行箱极简矢量图标。高辨识度，信息瞬间直达，适合追求现代清爽感的玩家。",
  bg: "#f8fafc",
  border: "#cbd5e1",
};

const S4 = {
  name: "方案四：世界地标剪影与旅游手账风 (World Landmarks & Travel Journal)",
  id: "style4",
  theme: "环球剪影 / 旅游手账 / 贴纸印记",
  desc: "以环球旅行手账和护照贴纸为核心叙事。落日余晖下的埃菲尔铁塔/自由女神天际线剪影、66号公路露营营火、城堡拱门、海关拒签趣味印戳与贴满世界机场三字码（JFK/CDG/HND）的手提箱，极具旅行代入感。",
  bg: "#f4ede2",
  border: "#b48c68",
};

console.log("Defining SVG generators...");
