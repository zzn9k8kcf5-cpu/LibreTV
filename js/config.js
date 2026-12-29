// 全局常量配置
const PROXY_URL = '/proxy/';    // 适用于 Cloudflare, Netlify (带重写), Vercel (带重写)
// const HOPLAYER_URL = 'https://hoplayer.com/index.html';
const SEARCH_HISTORY_KEY = 'videoSearchHistory';
const MAX_HISTORY_ITEMS = 5;

// 密码保护配置
// 注意：PASSWORD 环境变量是必需的，所有部署都必须设置密码以确保安全
const PASSWORD_CONFIG = {
    localStorageKey: 'passwordVerified',  // 存储验证状态的键名
    verificationTTL: 90 * 24 * 60 * 60 * 1000  // 验证有效期（90天，约3个月）
};

// 网站信息配置
const SITE_CONFIG = {
    name: 'LibreTV',
    url: 'https://libretv.is-an.org',
    description: '免费在线视频搜索与观看平台',
    logo: 'image/logo.png',
    version: '1.0.3'
};

// API站点配置
const API_SITES = {
    testSource: {
        api: 'https://www.example.com/api.php/provide/vod',
        name: '空内容测试源',
        adult: true
    }
    //ARCHIVE https://telegra.ph/APIs-08-12
};

// 定义合并方法
function extendAPISites(newSites) {
    Object.assign(API_SITES, newSites);
}

// 暴露到全局
window.API_SITES = API_SITES;
window.extendAPISites = extendAPISites;


// 添加聚合搜索的配置选项
const AGGREGATED_SEARCH_CONFIG = {
    enabled: true,             // 是否启用聚合搜索
    timeout: 8000,            // 单个源超时时间（毫秒）
    maxResults: 10000,          // 最大结果数量
    parallelRequests: true,   // 是否并行请求所有源
    showSourceBadges: true    // 是否显示来源徽章
};

// 抽象API请求配置
const API_CONFIG = {
    search: {
        // 只拼接参数部分，不再包含 /api.php/provide/vod/
        path: '?ac=videolist&wd=',
        pagePath: '?ac=videolist&wd={query}&pg={page}',
        maxPages: 50, // 最大获取页数
        headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
            'Accept': 'application/json'
        }
    },
    detail: {
        // 只拼接参数部分
        path: '?ac=videolist&ids=',
        headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
            'Accept': 'application/json'
        }
    }
};

// 优化后的正则表达式模式
const M3U8_PATTERN = /\$https?:\/\/[^"'\s]+?\.m3u8/g;

// 添加自定义播放器URL
const CUSTOM_PLAYER_URL = 'player.html'; // 使用相对路径引用本地player.html

// 增加视频播放相关配置
const PLAYER_CONFIG = {
    autoplay: true,
    allowFullscreen: true,
    width: '100%',
    height: '600',
    timeout: 15000,  // 播放器加载超时时间
    filterAds: true,  // 是否启用广告过滤
    autoPlayNext: true,  // 默认启用自动连播功能
    adFilteringEnabled: true, // 默认开启分片广告过滤
    adFilteringStorage: 'adFilteringEnabled' // 存储广告过滤设置的键名
};

// 增加错误信息本地化
const ERROR_MESSAGES = {
    NETWORK_ERROR: '网络连接错误，请检查网络设置',
    TIMEOUT_ERROR: '请求超时，服务器响应时间过长',
    API_ERROR: 'API接口返回错误，请尝试更换数据源',
    PLAYER_ERROR: '播放器加载失败，请尝试其他视频源',
    UNKNOWN_ERROR: '发生未知错误，请刷新页面重试'
};

// 添加进一步安全设置
const SECURITY_CONFIG = {
    enableXSSProtection: true,  // 是否启用XSS保护
    sanitizeUrls: true,         // 是否清理URL
    maxQueryLength: 100,        // 最大搜索长度
    // allowedApiDomains 不再需要，因为所有请求都通过内部代理
};

// 添加多个自定义API源的配置
const CUSTOM_API_CONFIG = {
    separator: ',',           // 分隔符
    maxSources: 5,            // 最大允许的自定义源数量
    testTimeout: 5000,        // 测试超时时间(毫秒)
    namePrefix: 'Custom-',    // 自定义源名称前缀
    validateUrl: true,        // 验证URL格式
    cacheResults: true,       // 缓存测试结果
    cacheExpiry: 5184000000,  // 缓存过期时间(2个月)
    adultPropName: 'isAdult' // 用于标记成人内容的属性名
};

// 隐藏内置黄色采集站API的变量
const HIDE_BUILTIN_ADULT_APIS = false;

/* 夜幕影院统一视觉升级 */
(() => {
  const style = document.createElement("style");

  style.textContent = `
  :root{
    color-scheme:dark;
    --night-blue:#79b8ff;
  }

  body{
    background:#080a0f!important;
    background-image:radial-gradient(
      ellipse at 50% 0%,
      #142035 0%,
      #080a0f 48%
    )!important;
    background-attachment:fixed!important;
    color:#f5f5f7!important;
    font-family:-apple-system,BlinkMacSystemFont,
    "PingFang SC",sans-serif!important;
    -webkit-font-smoothing:antialiased;
  }

  button{
    -webkit-appearance:none;
    appearance:none;
    -webkit-tap-highlight-color:transparent;
    transition:background-color .2s,transform .2s;
  }

  button:active{
    transform:scale(.97);
  }

  /* 品牌 */
  header h1.gradient-text{
    background:none!important;
    -webkit-text-fill-color:#f5f5f7!important;
    color:#f5f5f7!important;
    font-size:34px!important;
    font-weight:750!important;
    letter-spacing:1px;
  }

  header h1.gradient-text

  header .logo-icon,
  header a > svg:has(+ h1){
    display:none!important;
  }

  header.text-center{
    margin-top:18px!important;
  }

  header.text-center p{
    color:#93a4bc!important;
    font-size:14px!important;
    letter-spacing:4px;
  }

  /* 搜索区域 */
  #searchArea{
    padding:12px 0 24px;
  }

  #searchArea .max-w-2xl{
    max-width:760px!important;
  }

  #searchArea .items-stretch{
    background:#ffffff0d!important;
    border:1px solid #ffffff21!important;
    border-radius:19px!important;
    overflow:hidden!important;
    height:58px!important;
    box-shadow:0 12px 40px #0003!important;
    backdrop-filter:blur(25px);
    -webkit-backdrop-filter:blur(25px);
  }

  #searchInput{
    background:transparent!important;
    color:white!important;
    border:none!important;
    box-shadow:none!important;
    min-width:0!important;
    font-size:17px!important;
    padding:0 18px!important;
  }

  #searchInput

  #clearSearchInput{
    background:transparent!important;
    border:0!important;
  }

  #searchArea button[onclick="resetToHome()"]{
    background:#ffffff0c!important;
    color:#a8cfff!important;
    font-weight:500!important;
  }

  #searchArea button[onclick="search()"]{
    background:#f5f5f7!important;
    color:#10141b!important;
    font-weight:600!important;
    border-radius:14px!important;
    margin:5px!important;
  }

  /* 搜索结果 */
  #results{
    gap:20px!important;
  }

  #results > div{
    background:#151922!important;
    border:1px solid #ffffff0c!important;
    border-radius:19px!important;
    overflow:hidden!important;
    box-shadow:0 8px 24px #0003!important;
    transition:transform .25s ease!important;
  }

  #results > div:active{
    transform:scale(.98);
  }

  #results img{
    object-fit:cover!important;
    border-radius:12px!important;
  }

  #results h3{
    color:#f5f5f7!important;
    font-size:17px!important;
    font-weight:600!important;
  }

  /* 隐藏原版重复的豆瓣首页 */
  #doubanArea{
    display:none!important;
  }

  /* 统一颜色 */
  .bg-pink-600,
  .bg-pink-500,
  .bg-blue-600{
    background:#287ee8!important;
    border-radius:12px!important;
  }

  .text-pink-500,
  .text-pink-400,
  .text-blue-400{
    color:#8ec3ff!important;
  }

  /* 播放器顶部 */
  .player-header-fixed{
    background:#090c12df!important;
    backdrop-filter:blur(30px);
    -webkit-backdrop-filter:blur(30px);
    border-bottom:1px solid #ffffff12!important;
    padding:16px 4%!important;
  }

  .player-header-fixed h1{
    font-size:21px!important;
  }

  /* 选集按钮 */
  #episodesList{
    gap:12px!important;
  }

  #episodesList button{
    border-radius:13px!important;
    border:1px solid #ffffff12!important;
    min-height:46px;
    font-size:15px!important;
    font-weight:500;
  }

  #episodesList button:not(.active):not(.bg-blue-600){
    background:#ffffff0d;
    color:#e7eaf0;
  }

  #episodesList button.active{
    background:#287ee8!important;
    color:white!important;
  }

  /* 视频区域 */
  video{
    background:#000;
  }

  #player{
    overflow:hidden;
    border-radius:18px;
  }

  /* 弹窗 */
  #passwordModal > div,
  #settingsPanel,
  #historyPanel{
    background:#141821f5!important;
    border:1px solid #ffffff14!important;
    backdrop-filter:blur(28px);
    -webkit-backdrop-filter:blur(28px);
  }

  #passwordModal input{
    border-radius:14px!important;
    background:#ffffff0d!important;
    color:#fff!important;
  }

  footer{
    opacity:.65;
    font-size:12px!important;
  }

  @media(max-width:700px){
    header h1.gradient-text{
      font-size:28px!important;
    }

    .player-header-fixed h1{
      font-size:17px!important;
    }

    #searchArea .items-stretch{
      height:52px!important;
    }

    #searchInput{
      font-size:16px!important;
      padding:0 10px!important;
    }

    #results{
      gap:14px!important;
    }
  }
  `;

  document.head.appendChild(style);

  function setupNightCinema(){
    const logo=document.querySelector(
      "header h1.gradient-text"
    );

    if(logo){
      logo.textContent="夜幕影院";
    }

    const slogan=document.querySelector(
      "header.text-center p"
    );

    if(slogan){
      slogan.textContent="夜幕降临，好戏开场";
    }

    const homeButtons=document.querySelectorAll(
      'header a[onclick*="resetToHome"],'+
      '#homeButton,'+
      '#searchArea button[onclick="resetToHome()"]'
    );

    homeButtons.forEach(button=>{
      button.addEventListener("click",event=>{
        event.preventDefault();
        event.stopImmediatePropagation();
        location.href="/cinema";
      },true);
    });

    const input=document.getElementById("searchInput");

    if(input){
      document.title="搜索影视 · 夜幕影院";
      input.placeholder="搜索电影、电视剧、动漫";

      const params=new URLSearchParams(location.search);
      const keyword=params.get("wd");

      if(keyword){
        input.value=keyword;

        input.dispatchEvent(
          new Event("input",{bubbles:true})
        );

        const searchButton=document.querySelector(
          '#searchArea button[onclick="search()"]'
        );

        if(searchButton){
          setTimeout(()=>{
            if(input.value===keyword){
              searchButton.click();
            }
          },800);
        }
      }
    }
  }

  if(document.readyState==="loading"){
    document.addEventListener(
      "DOMContentLoaded",
      setupNightCinema
    );
  }else{
    setupNightCinema();
  }
})();
