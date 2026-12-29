export async function onRequest({ request }) {
  const url = new URL(request.url);
  const keyword = (url.searchParams.get("wd") || "").trim();
  const ids = url.searchParams.get("ids");

  const movies = [
    {
      vod_id: 10001,
      tmdb_id: 10378,
      vod_name: "大雄兔 Big Buck Bunny",
      vod_pic: "",
      vod_year: "2008",
      vod_area: "荷兰",
      vod_lang: "无对白",
      type_name: "动画电影",
      vod_remarks: "高清",
      vod_actor: "Blender Foundation",
      vod_director: "Sacha Goedegebure",
      vod_content: "Blender 基金会出品的开放授权动画短片。",
      vod_play_from: "m3u8",
      vod_play_url:
        "正片$https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8"
    }
  ];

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
    limit: 20,
    total: list.length,
    list
  }, {
    headers: {
      "Access-Control-Allow-Origin": "*"
    }
  });
}
