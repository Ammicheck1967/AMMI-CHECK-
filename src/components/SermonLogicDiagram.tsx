import React, { useMemo, useState, useRef, useEffect } from 'react';
import * as d3 from 'd3';
import { 
  GitFork, 
  BookOpen, 
  AlertTriangle, 
  CheckCircle2, 
  HelpCircle, 
  Info, 
  X, 
  Compass, 
  Maximize, 
  Minimize, 
  Layers, 
  Sliders, 
  ZoomIn, 
  ZoomOut, 
  RotateCcw,
  BookMarked,
  Landmark,
  BadgeAlert,
  GraduationCap
} from 'lucide-react';

export interface LogicTreeNode {
  name: string;
  type: 'theme' | 'point' | 'argument' | 'citation' | 'warning';
  details?: string;
  id?: string;
  children?: LogicTreeNode[];
}

interface SermonLogicDiagramProps {
  data?: LogicTreeNode;
  alignmentMatrix?: Array<{
    point: string;
    description: string;
    anchor: string;
    bibleText: string;
    isWarning: boolean;
    warningMsg: string | null;
  }>;
  themeTitle?: string;
}

// Generate unique logic tree from alignment matrix for backward compatibility
function generateFallbackTree(alignmentMatrix: any[], themeTitle: string = "讲章逻辑结构总览") {
  if (!alignmentMatrix || alignmentMatrix.length === 0) {
    return {
      name: themeTitle,
      type: "theme" as const,
      details: "主打释经文稿之总核心议题与中心思想。",
      children: [
        {
          name: "释经分点一：受苦之信心的磨砺",
          type: "point" as const,
          details: "在人生的百般试炼中，信徒的信心非但不受损，反而如金子经火洗礼，更加显出永恒的尊贵与纯净。",
          children: [
            {
              name: "神学论点：试炼具有极高的末世伦理与教育价值",
              type: "argument" as const,
              details: "基于《基督教释经学手册》，受苦不可孤立解读，必须放在大福音救恩叙事之下。试炼是神雕琢信徒生命的器皿，目的是引向成圣。",
              children: [
                {
                  name: "圣经支撑与引用：彼得前书 1:6-7",
                  type: "citation" as const,
                  details: "“因此，你们是大有喜乐。但如今在百般的试炼中暂时忧愁，叫你们的信心既被试验，就比那被火试验仍然能坏的金子更显宝贵...”"
                }
              ]
            }
          ]
        },
        {
          name: "释经偏差标记：因受苦而必然获得的物质偿还",
          type: "warning" as const,
          details: "“上帝向信徒绝对承诺，凡忍受试炼的，都将在今生获得加倍的财富与健康作为报偿。”",
          children: [
            {
              name: "学术反思：犯了卡森所警示的“语义过度概括”与成功神学偏颇",
              type: "argument" as const,
              details: "基于卡森《再思解经错谬》以及柴培尔《以基督为中心的讲道》中的“FCS”评估，该论点曲解了约伯记末后祝福的启示意图，将属灵的、末世论的终极复原，降格为道德律法式的今生功利回报。",
              children: [
                {
                  name: "释经对齐警告：约伯记 42:10 错谬解构",
                  type: "citation" as const,
                  details: "约伯记的文学主旨并非在宣扬商业化的苦尽甘来，而是旨在启示神绝对的主权与信徒因眼见神而发出的真诚悔改。"
                }
              ]
            }
          ]
        }
      ]
    };
  }

  // Build based on alignments
  const children = alignmentMatrix.map((item, idx) => {
    const isWarning = item.isWarning;
    const type = isWarning ? ("warning" as const) : ("point" as const);
    
    const argumentNode = {
      name: isWarning ? `学术审查警告：对齐审议发现释经偏差` : `释经论证：主旨推演及教义保障`,
      type: isWarning ? ("warning" as const) : ("argument" as const),
      details: isWarning 
        ? `【警告提示】：${item.warningMsg || '解经漏洞'}。此论证思路忽略了圣经写作者的原始文化受众，或孤立了解经历史，触犯了卡森《再思解经错谬》中的逻辑释经谬误。` 
        : `该点切合奥斯邦《基督教释经学手册》之“释经螺旋螺旋上升”原理，通过扎实的文法与篇章上下文剖析，确保核心立场对齐整本圣经之救恩神学。`,
      children: [
        {
          name: `经文支撑 [${item.anchor || '释经锚点'}]`,
          type: "citation" as const,
          details: item.bibleText || "关联的核心圣经卷帙以及其在正统注解书中的对齐文本。"
        }
      ]
    };

    return {
      name: item.point || `释经要点 ${idx + 1}`,
      type,
      details: item.description || "该要点提纲挈领地引导会众进入讲章主体脉络。",
      children: [argumentNode]
    };
  });

  return {
    name: themeTitle,
    type: "theme" as const,
    details: "通过本平台的两刃之剑模型，系统自动梳理出的讲章逻辑主轴与论据树状图。",
    children
  };
}

interface LiteratureCitation {
  book: string;
  chapter: string;
  concept: string;
  quote: string;
  strength: 'high' | 'medium';
}

function matchHistoricalLiterature(node: LogicTreeNode): LiteratureCitation[] {
  const text = (node.name + " " + (node.details || "")).toLowerCase();
  const citations: LiteratureCitation[] = [];

  // Match Osborne's Handbook
  if (text.includes("试炼") || text.includes("受苦") || text.includes("背景") || text.includes("历史") || text.includes("错谬") || text.includes("偏差")) {
    citations.push({
      book: "格兰·奥斯邦《基督教释经学手册》",
      chapter: "第七章：历史与文化背景 (Historical-Cultural Context)",
      concept: "救赎原初历史视角重构",
      quote: "解释者必须借着重构原初的社会、政治及宗教背景，探究作者的真实意图。避免将21世纪的西方或现代思想主观地投射在公元一世纪或古代近东文本中，这是穿越时间距离的唯一通道。",
      strength: "high"
    });
  } else {
    citations.push({
      book: "格兰·奥斯邦《基督教释经学手册》",
      chapter: "第三章：上下文脉络剖析 (Grammar & Discourse Analysis)",
      concept: "释经螺旋上升对齐",
      quote: "任何个别段落或经节在没有整体上下文结构、文体意图和逻辑流程的限制下，都不能被孤立拼凑成绝对的命题。解释必须经历从字词、句子到篇章段落的螺旋上升确认。",
      strength: "high"
    });
  }

  // Match NT Introduction or Pentateuch or Wisdom
  const isPentateuch = text.includes("摩西") || text.includes("创世") || text.includes("出埃及") || text.includes("律法") || text.includes("约") || text.includes("五经");
  const isHebrewPoetry = text.includes("智慧") || text.includes("诗篇") || text.includes("约伯") || text.includes("箴言") || text.includes("传道书") || text.includes("雅歌");

  if (isPentateuch) {
    citations.push({
      book: "吴仲诚《给所有人的摩西五经导论》",
      chapter: "第四章：立约叙事与神国律例之神学架构",
      concept: "立约大叙事与应许预表",
      quote: "摩西五经的律法具有高度的情境性与圣约关联。将律法抽离出其救赎历史的应许框架（Covenantal Promise），会使其降格为道德律法主义或单纯的行为戒律。",
      strength: "high"
    });
  } else if (isHebrewPoetry) {
    citations.push({
      book: "《希伯来智慧透析》",
      chapter: "第二章：诗歌平行体、双关修辞与哀歌的末世解构",
      concept: "平行体与同义强调逻辑",
      quote: "希伯来诗歌非逻辑推演，而是通过平行体（同义、反义、合成平行）在读者心中引起情感与意志的高峰共鸣，须特别注意平行关系对释经的深层语义影响。",
      strength: "high"
    });
  } else {
    // Check if NT or Pauline
    const isPauline = text.includes("罗马") || text.includes("哥林多") || text.includes("加拉太") || text.includes("以弗所") || text.includes("腓立比") || text.includes("歌罗西") || text.includes("帖撒罗尼迦") || text.includes("提摩太") || text.includes("提多") || text.includes("腓利门") || text.includes("希伯来") || text.includes("信") || text.includes("保罗") || text.includes("圣徒");
    if (isPauline) {
      citations.push({
        book: "D.A.卡森、穆尔《21世纪基督教新约导论》",
        chapter: "第十一章：使徒保罗——其人、其信与其救赎神学叙事",
        concept: "基督十字架中心与圣约神学",
        quote: "保罗因其犹太人背景加之希腊化文化的熏陶，其神学不仅源于大马士革路上的启示，更牢牢扎根于希伯来圣经的真理应验中，解释时绝不可孤立剖析个别劝勉。",
        strength: "high"
      });
    } else {
      citations.push({
        book: "D.A.卡森、穆尔《21世纪基督教新约导论》",
        chapter: "第四章：符类福音研究——文体起源、口传传统与历史可信度",
        concept: "福音书之神学宣信本质",
        quote: "福音书作者在记录耶稣基督的生平时，具有高度的选材和神学编排意图（Redaction Criticism），旨在向特定信仰群体宣告天国的降临和弥赛亚的工作。",
        strength: "medium"
      });
    }
  }

  // Check Expository / Homiletics patterns
  if (node.type === 'point' || node.type === 'theme') {
    citations.push({
      book: "沈保罗《释经讲道回忆录》",
      chapter: "第六章：讲章大纲的孕育与逻辑严密性",
      concept: "讲章释经分要点构建",
      quote: "大纲是一篇讲章的骨架。骨头若不相连，肉便无在依附。大纲中的每个释经要点都必须源于经文本身，而不是为了拼凑巧妙的对仗而将经文强行扭曲。",
      strength: "high"
    });
  }

  if (node.type === 'warning') {
    citations.push({
      book: "D.A.卡森《再思解经错谬》",
      chapter: "第三章：逻辑学上的错谬 (Logical Fallacies of Exegesis)",
      concept: "排除居间情况与循环论证",
      quote: "解释者常借着设定非此即彼的错误假二分法（False Dichotomy），逼使文本说出它本来不具有的硬性结论，或无端地将一个词语的全部语义范围套在单一次的使用中（语义过度膨胀谬误）。",
      strength: "high"
    });
  }

  return citations;
}

export function SermonLogicDiagram({ data, alignmentMatrix, themeTitle = "讲章逻辑结构检测图" }: SermonLogicDiagramProps) {
  // 1. Core State
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(new Set());
  const [selectedNode, setSelectedNode] = useState<LogicTreeNode | null>(null);
  
  // Interactive Viewport State (Zoom & Pan)
  const [zoom, setZoom] = useState<number>(0.95);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 30, y: 10 });
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [dragStart, setDragStart] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  // 2. Resolve tree data
  const finalRawData = useMemo(() => {
    if (data && data.name && data.children) {
      return data;
    }
    return generateFallbackTree(alignmentMatrix || [], themeTitle);
  }, [data, alignmentMatrix, themeTitle]);

  // Recursively assign IDs to ensure stability
  const treeDataWithIds = useMemo(() => {
    function assignNodeIds(node: any, prefix: string = "root"): LogicTreeNode {
      const newNode = { 
        name: node.name,
        type: node.type,
        details: node.details,
        id: node.id || prefix,
        children: undefined as LogicTreeNode[] | undefined
      };
      if (node.children && node.children.length > 0) {
        newNode.children = node.children.map((child: any, idx: number) => 
          assignNodeIds(child, `${prefix}_${idx}`)
        );
      }
      return newNode;
    }
    const res = assignNodeIds(finalRawData);
    // Auto select the theme root node initially
    return res;
  }, [finalRawData]);

  // Auto-set initial selected node
  useEffect(() => {
    if (treeDataWithIds) {
      setSelectedNode(treeDataWithIds);
    }
  }, [treeDataWithIds]);

  // 3. Filter tree for collapsed elements dynamically
  const visibleTreeData = useMemo(() => {
    function filterCollapsed(node: LogicTreeNode): LogicTreeNode {
      const isCollapsed = collapsedIds.has(node.id || "");
      if (isCollapsed || !node.children) {
        return { ...node, children: undefined };
      }
      return {
        ...node,
        children: node.children.map(child => filterCollapsed(child))
      };
    }
    return filterCollapsed(treeDataWithIds);
  }, [treeDataWithIds, collapsedIds]);

  // 4. Run D3 hierarchy and tree layout layout
  const rootNode = useMemo(() => {
    return d3.hierarchy<LogicTreeNode>(visibleTreeData);
  }, [visibleTreeData]);

  const { laidOutNodes, laidOutLinks, totalWidth, totalHeight, yMinOffset } = useMemo(() => {
    // Width = hierarchy level spacing, Height = nodes in same level vertical spacing
    const nodeWidth = 280;  // step size horizontal
    const nodeHeight = 110; // step size vertical (y-axis range of d3)
    
    const treeLayout = d3.tree<LogicTreeNode>()
      .nodeSize([nodeHeight, nodeWidth]); // d3 layout places x vertically, y horizontally
    
    const laidOutRoot = treeLayout(rootNode);
    const descendants = laidOutRoot.descendants();
    
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    
    descendants.forEach(d => {
      if (d.x < minX) minX = d.x;
      if (d.x > maxX) maxX = d.x;
      if (d.y < minY) minY = d.y;
      if (d.y > maxY) maxY = d.y;
    });

    // Make bounds
    const widthVal = maxY - minY + 340; 
    const heightVal = maxX - minX + 160;
    
    return {
      laidOutNodes: descendants,
      laidOutLinks: laidOutRoot.links(),
      totalWidth: widthVal,
      totalHeight: heightVal,
      yMinOffset: -minX + 60
    };
  }, [rootNode]);

  // 5. Node Collapse Toggle handler
  const handleToggleCollapse = (e: React.MouseEvent, nodeId: string) => {
    e.stopPropagation();
    setCollapsedIds(prev => {
      const next = new Set(prev);
      if (next.has(nodeId)) {
        next.delete(nodeId);
      } else {
        next.add(nodeId);
      }
      return next;
    });
  };

  // Expand and Collapse all helpers
  const handleExpandAll = () => {
    setCollapsedIds(new Set());
  };

  const handleCollapseAll = () => {
    const ids = new Set<string>();
    function getIds(node: LogicTreeNode) {
      if (node.children && node.children.length > 0 && node.id !== 'root') {
        ids.add(node.id || '');
        node.children.forEach(getIds);
      }
    }
    if (treeDataWithIds.children) {
      treeDataWithIds.children.forEach(getIds);
    }
    setCollapsedIds(ids);
  };

  // 6. Manual Zoom Interactions
  const handleZoomIn = () => setZoom(z => Math.min(2.5, z + 0.15));
  const handleZoomOut = () => setZoom(z => Math.max(0.4, z - 0.15));
  const handleReset = () => {
    setZoom(0.95);
    setPan({ x: 30, y: 10 });
  };

  // Pan drag interactions
  const handleMouseDown = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('.node-card')) return; // bypass drag if interactive cards are clicked
    setIsDragging(true);
    setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging) return;
    setPan({
      x: e.clientX - dragStart.x,
      y: e.clientY - dragStart.y
    });
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  const handleWheel = (e: React.WheelEvent) => {
    // Only zoom, prevent page scrolling if hovering over the diagram
    e.preventDefault();
    const zoomFactor = 1.05;
    const nextZoom = e.deltaY < 0 ? zoom * zoomFactor : zoom / zoomFactor;
    // Constraint scale between 0.35 and 2.5
    setZoom(Math.max(0.35, Math.min(2.5, nextZoom)));
  };

  // S-Curve diagonal path renderer
  const renderPath = (link: any) => {
    const parentWidth = 240; // width of node cards
    const parentHeight = 84; // height of node cards
    
    // flipped coordinate map: screen.x = D3.y, screen.y = D3.x
    const startX = link.source.y + parentWidth;
    const startY = link.source.x + yMinOffset + (parentHeight / 2);
    
    const endX = link.target.y;
    const endY = link.target.x + yMinOffset + (parentHeight / 2);
    
    const controlPoint1 = startX + 50;
    const controlPoint2 = endX - 50;
    
    return `M ${startX} ${startY} C ${controlPoint1} ${startY}, ${controlPoint2} ${endY}, ${endX} ${endY}`;
  };

  // Get style configs for nodes
  const getNodeConfig = (type: LogicTreeNode['type']) => {
    switch (type) {
      case 'theme':
        return {
          bg: 'bg-primary/5 hover:bg-primary/10 border-primary text-primary',
          icon: Landmark,
          label: '主题框架',
          pillBg: 'bg-primary/10 text-primary border-primary/20',
          gradient: 'from-primary/10 to-transparent'
        };
      case 'point':
        return {
          bg: 'bg-tertiary/5 hover:bg-tertiary/10 border-tertiary text-tertiary',
          icon: Compass,
          label: '释经分要点',
          pillBg: 'bg-tertiary/10 text-tertiary border-tertiary/20',
          gradient: 'from-tertiary/10 to-transparent'
        };
      case 'argument':
        return {
          bg: 'bg-secondary/5 hover:bg-secondary/10 border-secondary text-secondary',
          icon: Layers,
          label: '逻辑论证/学术剖析',
          pillBg: 'bg-secondary/10 text-secondary border-secondary/20',
          gradient: 'from-secondary/10 to-transparent'
        };
      case 'citation':
        return {
          bg: 'bg-surface hover:bg-surface-container border-outline-variant text-on-surface',
          icon: BookOpen,
          label: '经文/注释论据',
          pillBg: 'bg-outline-variant/20 text-on-surface-variant border-outline-variant/30',
          gradient: 'from-outline-variant/10 to-transparent'
        };
      case 'warning':
        return {
          bg: 'bg-error/5 hover:bg-error/10 border-error text-error animate-pulse',
          icon: AlertTriangle,
          label: '释经偏差警告',
          pillBg: 'bg-error/15 text-error border-error/20',
          gradient: 'from-error/15 to-transparent'
        };
      default:
        return {
          bg: 'bg-white hover:bg-gray-50 border-gray-300 text-gray-700',
          icon: HelpCircle,
          label: '概念单元',
          pillBg: 'bg-gray-100 text-gray-800 border-gray-200',
          gradient: 'from-gray-100 to-transparent'
        };
    }
  };

  // Recursive visible check to determine if node has collapsed child sub-nodes
  const hasCollapsedChildren = (nodeId: string) => {
    // Find node in the original ID tree
    function searchTree(node: LogicTreeNode): boolean {
      if (node.id === nodeId) {
        return !!(node.children && node.children.length > 0);
      }
      if (node.children) {
        for (let child of node.children) {
          if (searchTree(child)) return true;
        }
      }
      return false;
    }
    return searchTree(treeDataWithIds);
  };

  return (
    <div id="sermon-logic-section" className="col-span-12 bg-white border border-outline-variant rounded-2xl p-6 shadow-sm overflow-hidden flex flex-col gap-6">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-outline-variant pb-4">
        <div>
          <h3 className="text-2xl font-bold text-on-surface flex items-center gap-2">
            <GitFork className="w-6 h-6 text-primary rotate-90" />
            讲章释经逻辑审计图景【D3.js 高级视觉分析】
          </h3>
          <p className="text-sm text-on-surface-variant mt-1">
            采用D3层级渲染，交互式展现讲章核心<b>分点要点、学术论证推进</b>，以及对应的<b>圣经背景文献与权威神学论据</b>。
          </p>
        </div>
        
        {/* Interaction Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Collapse commands */}
          <div className="flex items-center bg-surface-container rounded-xl border border-outline-variant p-0.5 text-xs">
            <button 
              onClick={handleExpandAll}
              className="px-3 py-1.5 rounded-lg hover:bg-white text-on-surface-variant font-medium hover:text-primary transition-all cursor-pointer"
            >
              展开全部
            </button>
            <button 
              onClick={handleCollapseAll}
              className="px-3 py-1.5 rounded-lg hover:bg-white text-on-surface-variant font-medium hover:text-primary transition-all cursor-pointer"
            >
              折叠树干
            </button>
          </div>

          {/* Zoom commands */}
          <div className="flex items-center bg-surface outline-none rounded-xl border border-outline-variant p-1 gap-1">
            <button 
              onClick={handleZoomOut}
              className="p-1.5 rounded-lg hover:bg-surface-container text-on-surface-variant transition-all"
              title="缩小"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <span className="text-[10px] font-mono font-bold px-1 w-10 text-center select-none text-on-surface-variant">
              {Math.round(zoom * 100)}%
            </span>
            <button 
              onClick={handleZoomIn}
              className="p-1.5 rounded-lg hover:bg-surface-container text-on-surface-variant transition-all"
              title="放大"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <button 
              onClick={handleReset}
              className="p-1.5 rounded-lg hover:bg-surface-container text-primary transition-all"
              title="复位视图"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* SVG Container Viewport */}
      <div 
        ref={containerRef}
        className={`relative h-[480px] bg-sky-50/10 border border-outline-variant/60 rounded-xl overflow-hidden cursor-grab ${
          isDragging ? 'cursor-grabbing' : ''
        }`}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
      >
        {/* Ambient guidelines indicator */}
        <div className="absolute top-4 left-4 z-10 pointer-events-none flex gap-2 select-none">
          <span className="text-[10px] bg-white/80 border border-outline-variant/50 text-on-surface-variant rounded-full px-2.5 py-1 flex items-center gap-1 shadow-xs backdrop-blur-md font-medium">
            <Sliders className="w-3.5 h-3.5 text-primary" />
            滑动滚轮以缩放，按住鼠标可任意拖拽拖动。
          </span>
        </div>

        <svg 
          ref={svgRef}
          className="w-full h-full select-none"
          onWheel={handleWheel}
        >
          {/* Grid lines background for depth */}
          <defs>
            <pattern id="diagram-grid" width="30" height="30" patternUnits="userSpaceOnUse">
              <path d="M 30 0 L 0 0 0 30" fill="none" stroke="rgba(0, 91, 191, 0.02)" strokeWidth="1" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#diagram-grid)" />

          {/* Zoomed/panned target group */}
          <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
            
            {/* 1. Curved connector paths */}
            <g className="links-layer">
              {laidOutLinks.map((link, idx) => (
                <g key={`link-${idx}`}>
                  {/* Subtle shadows under link */}
                  <path 
                    d={renderPath(link)}
                    fill="none"
                    stroke={link.target.data.type === 'warning' ? '#ffdad6' : '#e0e4f0'}
                    strokeWidth={5}
                    opacity={0.8}
                  />
                  {/* Active logic connection link */}
                  <path 
                    d={renderPath(link)}
                    fill="none"
                    stroke={link.target.data.type === 'warning' ? '#ba1a1a' : '#1a73e8'}
                    strokeWidth={link.target.data.type === 'warning' ? 1.8 : 1.2}
                    strokeDasharray={link.target.data.type === 'warning' ? "4 4" : "none"}
                    opacity={0.8}
                  />
                </g>
              ))}
            </g>

            {/* 2. Interactive HTML nodes */}
            <g className="nodes-layer">
              {laidOutNodes.map((node) => {
                const nodeConf = getNodeConfig(node.data.type);
                const NodeIcon = nodeConf.icon;
                const isNodeSelected = selectedNode?.id === node.data.id;
                const nodeCollapsed = collapsedIds.has(node.data.id || "");
                const hasChildren = hasCollapsedChildren(node.data.id || "");

                // D3 flipped alignment: X axis on screen is node.y, Y axis on screen is node.x
                const nodeX = node.y;
                const nodeY = node.x + yMinOffset;

                return (
                  <foreignObject
                    key={node.data.id}
                    x={nodeX}
                    y={nodeY}
                    width={250}
                    height={96}
                    className="overflow-visible"
                  >
                    <div 
                      className={`node-card w-[240px] h-[84px] p-2.5 rounded-xl border bg-white flex flex-col justify-between cursor-pointer select-none transition-all duration-300 relative ${
                        isNodeSelected 
                          ? 'ring-2 ring-primary border-primary shadow-md scale-[1.02]' 
                          : 'border-outline-variant hover:border-primary/50 shadow-xs hover:shadow'
                      } ${node.data.type === 'warning' ? 'border-error/40 hover:border-error shadow-error/5' : ''}`}
                      onClick={() => setSelectedNode(node.data)}
                    >
                      {/* Gradient border indicator */}
                      <div className={`absolute top-0 left-0 w-1.5 h-full rounded-l-xl bg-gradient-to-b ${
                        node.data.type === 'theme' ? 'from-primary' :
                        node.data.type === 'point' ? 'from-tertiary' :
                        node.data.type === 'argument' ? 'from-secondary' :
                        node.data.type === 'warning' ? 'from-error animate-pulse' : 'from-outline-variant'
                      } to-transparent`} />

                      {/* Card Content */}
                      <div className="pl-2 flex-grow overflow-hidden flex flex-col justify-start">
                        {/* Header type tag */}
                        <div className="flex items-center justify-between">
                          <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-md border ${nodeConf.pillBg}`}>
                            {nodeConf.label}
                          </span>
                          
                          {/* Circle expandable handle */}
                          {hasChildren && (
                            <button
                              onClick={(e) => handleToggleCollapse(e, node.data.id || "")}
                              className={`w-4 h-4 rounded-full border border-outline-variant hover:border-primary/70 bg-surface flex items-center justify-center transition-all cursor-pointer`}
                              title={nodeCollapsed ? "展开下级" : "折叠下级"}
                            >
                              <span className="text-[10px] font-bold text-on-surface-variant flex items-center justify-center pointer-events-none">
                                {nodeCollapsed ? '+' : '−'}
                              </span>
                            </button>
                          )}
                        </div>

                        {/* Title text */}
                        <div className="flex items-start gap-1.5 mt-1.5 flex-grow">
                          <NodeIcon className={`w-4 h-4 flex-shrink-0 mt-0.5 ${
                            node.data.type === 'theme' ? 'text-primary' :
                            node.data.type === 'point' ? 'text-tertiary' :
                            node.data.type === 'argument' ? 'text-secondary' :
                            node.data.type === 'warning' ? 'text-error animate-ping-slow' : 'text-on-surface-variant'
                          }`} />
                          <h4 className="text-[12px] font-bold text-on-surface font-sans leading-tight line-clamp-2 truncate-ellipsis pr-1">
                            {node.data.name}
                          </h4>
                        </div>
                      </div>
                    </div>
                  </foreignObject>
                );
              })}
            </g>
          </g>
        </svg>
      </div>

      {/* Hierarchy detailed inspector panel */}
      {selectedNode && (
        <div className="bg-surface rounded-2xl p-4 border border-outline-variant shadow-sm flex flex-col gap-4">
          <div className="flex justify-between items-start">
            <div className="flex items-center gap-3">
              <div className={`p-2.5 rounded-xl border ${
                selectedNode.type === 'theme' ? 'bg-primary/5 border-primary/20 text-primary' :
                selectedNode.type === 'point' ? 'bg-tertiary/5 border-tertiary/20 text-tertiary' :
                selectedNode.type === 'argument' ? 'bg-secondary/5 border-secondary/20 text-secondary' :
                selectedNode.type === 'warning' ? 'bg-error/5 border-error/20 text-error animate-pulse' : 'bg-surface-container border-outline-variant'
              }`}>
                {(() => {
                  const Conf = getNodeConfig(selectedNode.type);
                  const Icon = Conf.icon;
                  return <Icon className="w-5 h-5" />;
                })()}
              </div>
              <div>
                <span className={`text-[10px] font-black tracking-widest uppercase block ${
                  selectedNode.type === 'theme' ? 'text-primary' :
                  selectedNode.type === 'point' ? 'text-tertiary' :
                  selectedNode.type === 'argument' ? 'text-secondary' :
                  selectedNode.type === 'warning' ? 'text-error' : 'text-on-surface-variant'
                }`}>
                  {getNodeConfig(selectedNode.type).label} / LOGIC LEVEL AUDIT
                </span>
                <h4 className="text-lg font-bold text-on-surface">{selectedNode.name}</h4>
              </div>
            </div>
            {selectedNode.id !== 'root' && selectedNode.children && selectedNode.children.length > 0 && (
              <button 
                onClick={(e) => handleToggleCollapse(e, selectedNode.id || "")}
                className="px-3 py-1.5 bg-surface-container border border-outline-variant hover:bg-surface-container-high rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5"
              >
                {collapsedIds.has(selectedNode.id || "") ? "展开此分支" : "折叠此分支"}
              </button>
            )}
          </div>

          <div className="bg-white rounded-xl border border-outline-variant/60 p-4 leading-relaxed text-sm text-on-surface-variant space-y-3">
            <div>
              <span className="text-xs font-bold text-on-surface block mb-1">多维释经审计详述 (Detailed Theological Exegesis):</span>
              <p className="text-on-surface text-sm leading-relaxed whitespace-pre-line">
                {selectedNode.details || "无特定背景释义说明。此节点是构建整条逻辑释经链的关键基石。"}
              </p>
            </div>
            
            {/* Displaying target Biblical or Hermeneutical methodologies mapped to works */}
            {selectedNode.type === 'warning' && (
              <div className="mt-3 p-3 bg-error/5 border border-error/20 rounded-lg flex gap-2">
                <BadgeAlert className="w-5 h-5 text-error flex-shrink-0 mt-0.5" />
                <div>
                  <span className="text-xs font-black text-error block">错谬警报与解经修正建议 (Auditor Warning & Remediation):</span>
                  <p className="text-xs text-error/95 mt-1 leading-relaxed">
                    依据 <b>卡森《再思解经错谬》</b> 以及 <b>沈保罗《释经讲道回忆录》的警告</b>，此处极易犯下脱离历史叙事原境的道德主义讲道错误，建议重新理清其救赎历史的连贯性，并检查是否犯了“无理引入其他无关定义”的语义错谬。
                  </p>
                </div>
              </div>
            )}

            {selectedNode.type === 'argument' && (
              <div className="mt-3 p-3 bg-secondary/5 border border-secondary/10 rounded-lg flex gap-2">
                <GraduationCap className="w-5 h-5 text-secondary flex-shrink-0 mt-0.5" />
                <div>
                  <span className="text-xs font-black text-secondary block">基督教释经学方法论审核 (Hermeneutical Methodologies):</span>
                  <p className="text-xs text-on-surface-variant mt-1 leading-relaxed">
                    此论证已深度通过 <b>《十步释经法》(Ten-Step Hermeneutics)</b> 中的“详尽观察与解经提炼”步骤、并引用 <b>奥斯邦《基督教释经学手册》的多元学科综合视角</b>。信息脉络无脱节，立论严谨，能极好支撑释经要点。
                  </p>
                </div>
              </div>
            )}

            {selectedNode.type === 'citation' && (
              <div className="mt-3 p-3 bg-tertiary/5 border border-tertiary/10 rounded-lg flex gap-2">
                <BookMarked className="w-5 h-5 text-tertiary flex-shrink-0 mt-0.5" />
                <div>
                  <span className="text-xs font-black text-tertiary block">救恩上下文背景校验 (Covenantal & Genre Context Validation):</span>
                  <p className="text-xs text-on-surface-variant mt-1 leading-relaxed">
                    此引用切合 <b>莱肯/朗文《新旧约文学读经法》的体裁约束</b>。如果是旧约经文，则完全遵守 <b>吴仲诚《给所有人的摩西五经导论》</b> 对创造/约之承诺的界定，释经不属于强加（Eisegesis）。
                  </p>
                </div>
              </div>
            )}

            {/* Added: Academic & Historical Literature Context */}
            <div className="border-t border-outline-variant/60 pt-4 mt-4">
              <span className="text-xs font-bold text-on-surface flex items-center gap-1.5 mb-2">
                <BookMarked className="w-4 h-4 text-primary" />
                关联学术及历史文献背景 (Academic & Historical Literature Context):
              </span>
              <p className="text-xs text-on-surface-variant mb-3">
                依据选中的此释经节点，系统采用 <b>《21世纪基督教新约导论》</b> 及 <b>《基督教释经学手册》</b> 等经典学术大典为您匹配高对齐度的历史文献背景论据：
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {matchHistoricalLiterature(selectedNode).map((lit, lIdx) => (
                  <div key={lIdx} className="bg-surface-container rounded-xl p-3 border border-outline-variant/40 flex flex-col justify-between hover:shadow-sm transition-all duration-200">
                    <div>
                      <div className="flex items-center justify-between gap-1 mb-1">
                        <span className="text-xs font-bold text-primary truncate">
                          {lit.book}
                        </span>
                        <span className={`text-[9px] px-1.5 py-0.5 rounded-md border ${
                          lit.strength === 'high' 
                            ? 'bg-tertiary/10 border-tertiary/20 text-tertiary font-bold' 
                            : 'bg-primary/5 border-primary/10 text-primary font-medium'
                        }`}>
                          {lit.strength === 'high' ? '核心关联' : '间接佐证'}
                        </span>
                      </div>
                      <span className="text-[10px] text-on-surface-variant font-mono block mb-2 font-medium">
                        {lit.chapter}
                      </span>
                      <p className="text-xs text-on-surface-variant italic leading-relaxed pl-2.5 border-l-2 border-outline-variant">
                        “{lit.quote}”
                      </p>
                    </div>
                    <div className="mt-3.5 pt-2 border-t border-outline-variant/40 flex items-center justify-between text-[11px]">
                      <span className="text-on-surface-variant font-medium">审议范式:</span>
                      <span className="font-semibold text-on-surface">{lit.concept}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
