export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const params = url.searchParams;

  const keyword = (params.get("wd") || "").trim();
  const type = params.get("type") || "trending";
  const page = Math.min(
    500,
    Math.max(1, parseInt(params.get("page")) || 1)
  );

  const key = env.TMDB_API_KEY;
  const token = env.TMDB_READ_TOKEN;

  if (!key && !token) {
    return Response.json({
      error: "未配置 TMDB API 密钥"
    }, { status: 500 });
  }

  const routes = {
    trending: "/trending/all/day",
    movie: "/movie/popular",
    tv: "/tv/popular",
    top: "/movie/top_rated",
    latest: "/movie/now_playing",
    upcoming: "/movie/upcoming",
    animation: "/discover/movie",
    documentary: "/discover/movie",
    korea: "/discover/tv",
    japan: "/discover/tv",
    usa: "/discover/tv",
    china: "/discover/tv",
    uk: "/discover/tv"
  };

  const route = keyword
    ? "/search/multi"
    : Object.hasOwn(routes, type)
      ? routes[type]
      : routes.trending;

  const lookup=params.get("lookup"),id=params.get("id");
  if(lookup && (!["movie","tv"].includes(lookup)||!/^\d{1,10}$/.test(id||"")))
    return Response.json({error:"无效影片编号"},{status:400});
  const api = new URL(
    "https://api.themoviedb.org/3" + (lookup ? "/"+lookup+"/"+id : route)
  );

  if(lookup)api.searchParams.set("append_to_response","external_ids");
  api.searchParams.set("language", "zh-CN");
  api.searchParams.set("page", String(page));
  api.searchParams.set("include_adult", "false");

  const headers = {
    Accept: "application/json"
  };

  if (token) {
    headers.Authorization = "Bearer " + token;
  } else {
    api.searchParams.set("api_key", key);
  }

  if (keyword) {
    api.searchParams.set("query", keyword);
  } else {
    const countries = {
      korea: "KR",
      japan: "JP",
      usa: "US",
      china: "CN",
      uk: "GB"
    };

    if (Object.hasOwn(countries, type)) {
      api.searchParams.set(
        "with_origin_country",
        countries[type]
      );
    }

    if (type === "animation") {
      api.searchParams.set("with_genres", "16");
    }

    if (type === "documentary") {
      api.searchParams.set("with_genres", "99");
    }
  }

  try {
    const response = await fetch(api, {
      headers,
      cf: { cacheTtl: 3600 }
    });

    if (!response.ok) {
      return Response.json({
        error: "TMDB 请求失败",
        status: response.status
      }, { status: response.status });
    }

    const data = await response.json();

    if(lookup)return Response.json({
      imdb:data.external_ids?.imdb_id||data.imdb_id||null,
      seasons:(data.seasons||[]).filter(s=>s.season_number>0&&s.episode_count>0)
        .map(s=>[s.season_number,s.episode_count])
    },{headers:{"Cache-Control":"public, max-age=3600"}});
    const list = (data.results || [])
      .filter(item =>
        (item.title || item.name) &&
        item.media_type !== "person" &&
        !item.adult
      )
      .map(item => ({
        id: item.id,
        title: item.title || item.name,
        original_title:
          item.original_title || item.original_name,
        poster: item.poster_path
          ? "https://image.tmdb.org/t/p/w500" +
            item.poster_path
          : "",
        backdrop: item.backdrop_path
          ? "https://image.tmdb.org/t/p/w1280" +
            item.backdrop_path
          : "",
        rating: (item.vote_average || 0).toFixed(1),
        overview: item.overview || "暂无中文简介",
        date: item.release_date ||
          item.first_air_date || "",
        type: item.media_type ||
          (item.title ? "movie" : "tv"),
        language: item.original_language
      }));

    return Response.json({
      success: true,
      page: data.page,
      total: data.total_results,
      total_pages: data.total_pages,
      list
    }, {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "public, max-age=1800"
      }
    });

  } catch {
    return Response.json({
      error: "无法连接 TMDB"
    }, { status: 502 });
  }
}
