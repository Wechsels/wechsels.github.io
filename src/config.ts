export type Lang = 'zh' | 'en';
export const langs: Lang[] = ['zh', 'en'];
export const site = {
  name: 'Wechsels',
  author: 'He Yurui',
  email: 'heyurui@mail.ustc.edu.cn',
  github: 'https://github.com/Wechsels',
  url: 'https://wechsels.github.io/',
  description: {
    zh: 'He Yurui 的个人网站，记录材料研究、技术探索、开源项目与日常思考。',
    en: 'The personal site of He Yurui. Writing about materials research, software and ideas in progress.',
  }
};

export const sections = [
  { path: '', zh: '首页', en: 'Home' },
  { path: 'about/', zh: '关于', en: 'About' },
  { path: 'blog/', zh: '博客', en: 'Blog' },
  { path: 'research/', zh: '研究', en: 'Research' },
  { path: 'projects/', zh: '项目', en: 'Projects' },
  { path: 'garden/', zh: '花园', en: 'Garden' },
  { path: 'archive/', zh: '归档', en: 'Archive' },
];

export const local = (lang: Lang, path = '') => (lang === 'en' ? '/en/' : '/') + path;
export const localizedPaths = () => langs.map(lang => ({
  params: { lang: lang === 'zh' ? undefined : lang }, props: { lang }
}));

export const projects = [
  {
    repo: 'SilentUpdate', stack: ['PowerShell', 'WinGet', 'Windows'],
    zh: '把软件更新留到电脑空闲的时候。先看清哪些程序会变，再从托盘安排更新、查看记录。',
    en: 'An idle-aware Windows updater. Preview changes, schedule updates from the tray and review the history.',
  },
  {
    repo: 'HANDWRITE_TTF_FONTBUILDER', name: 'Handwrite',
    stack: ['TypeScript', 'TrueType'],
    zh: '把手写的单字做成一套可以安装和排版的 TrueType 字体。',
    en: 'Build an installable TrueType font from individual handwritten characters.',
  },
  {
    repo: 'ucas-beamer', name: 'UCAS Beamer', stack: ['LaTeX', 'Beamer'],
    zh: '为中国科学院大学制作的 Beamer 模板，用 LaTeX 排版学术报告里的公式、图表和正文。',
    en: 'A LaTeX Beamer template for research talks at the University of Chinese Academy of Sciences.',
  },
  {
    repo: 'USTC-Mat.Chem-Skill', name: 'Materials Chemistry', stack: ['Python', 'PowerPoint'],
    zh: '一套材料合成化学课程汇报工具，含幻灯片母版、排版规范和自动检查脚本。',
    en: 'A presentation toolkit for a materials chemistry course, with slide masters, typography guidelines and automated checks.',
  },
  {
    repo: 'USTC_MANUAL_CLASS_SCHEDULING', name: 'Course Planner', stack: ['JavaScript', 'XLSX'],
    zh: '从本地课程表读取数据，在可视化时间表上手动安排一周的课程。',
    en: 'Load a local spreadsheet and arrange a week of classes on a visual timetable.',
  }
];

export type Publication = { title: string; venue: string; year: number; url: string };
export const publications: Publication[] = [];
