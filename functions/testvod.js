import catalog from "../films.json";
export async function onRequest({ request }) {
  const url = new URL(request.url);
  const keyword = (url.searchParams.get("wd") || "").trim();
  const ids = url.searchParams.get("ids");

  const movies = catalog.map(({film:m,url:link,source,license})=>({
    vod_id:m.id===10378?10001:10000000+m.id,
    tmdb_id:m.id, film:m, source, license,
    vod_name:m.title===m.original_title?m.title:m.title+" "+m.original_title,
    vod_pic:m.poster, vod_year:m.date.slice(0,4),
    vod_lang:m.language, type_name:"电影", vod_remarks:"正片",
    vod_content:m.overview,
    vod_play_from:link.endsWith(".mp4")?"mp4":"m3u8",
    vod_play_url:"正片$"+link
  }));

  let list = movies;

  if (ids) {
    list = movies.filter(m =>
      ids.split(",").includes(String(m.vod_id))
    );
  } else if (keyword) {
    list = movies.filter(m =>
      m.vod_name.toLowerCase().includes(keyword.toLowerCase())
    );
  }

  return Response.json({
    code: 1,
    msg: "数据列表",
    page: 1,
    pagecount: 1,
    limit: movies.length,
    total: list.length,
    list
  }, {
    headers: {
      "Access-Control-Allow-Origin": "*"
    }
  });
}
