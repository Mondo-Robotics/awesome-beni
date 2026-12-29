import { round } from "./config";
import { request, startLogin, logout } from "./auth";
import { useEffect, useState, useRef, type ReactNode } from "react";
import {
  categories as cats,
  valid,
  blank,
  isVote,
  type Choice,
  type Saved,
  type Entry,
  type Tally,
  origin,
  snapshot,
} from "./model";

import other from "./other.json";
type Locale = (cn: string, en: string) => string;
type Panel =
  | "author"
  | "review"
  | "rules"
  | "entry"
  | "receipt"
  | "tally"
  | "conflict";
const icons = {
  book: "M2 3h7v1h2v1h2V4h2V3h7v16h-7v1h-2v1h-2v-1H9v-1H2ZM4 5v12h5v1h2V7H9V6H7V5Zm16 0h-3v1h-2v1h-2v11h2v-1h5Z",
  ballot:
    "M5 3h3V1h8v2h3v2h2v17H3V5h2Zm0 4v13h14V7h-3v1H8V7Zm5-4v3h4V3Zm-3 9h2v2h2v-2h2v-2h2V9h2v3h-2v2h-2v2h-2v2H9v-2H7Z",
  star: "M10 1h4v4h2v3h7v4h-3v2h-2v4h1v4h-4v-2h-2v-1h-2v1H9v2H5v-4h1v-4H4v-2H1V8h7V5h2Z",
  ok: "M2 10h4v3h3v3h2v-3h2v-3h2V7h2V4h5v5h-3v3h-2v3h-2v3h-2v3H8v-2H6v-2H4v-2H2Z",
  close:
    "M3 3h4v3h3v3h4V6h3V3h4v4h-3v3h-3v4h3v3h3v4h-4v-3h-3v-3h-4v3H7v3H3v-4h3v-3h3v-4H6V7H3Z",
  none: "M6 2h12v2h2v2h2v12h-2v2h-2v2H6v-2H4v-2H2V6h2V4h2Zm1 2v2H5v2H4v8h2v2h2v2h8v-2h2v-2h2V8h-2V6h-2V4Zm0 7h10v2H7Z",
  expand: "M2 2h8v3H5v5H2Zm12 0h8v8h-3V5h-5ZM2 14h3v5h5v3H2Zm17 0h3v8h-8v-3h5Z",
  link: "M9 3h4v2h2v2h2v3h-3V8h-2V6H9v3H6v3h2v2h2v3H7v-2H5v-2H3V9h2V7h2V5h2Zm7 6h3v2h2v5h-2v2h-2v2h-2v2h-5v-2H8v-2H6v-3h3v2h2v2h3v-2h2v-2h2v-3h-2ZM8 11h8v3H8Z",
};
function Pixel({ name }: { name: keyof typeof icons }) {
  return (
    <svg
      className="pixel"
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="currentColor"
    >
      <path fillRule="evenodd" d={icons[name]} />
    </svg>
  );
}
const icon = (i: number) => (
  <img
    alt=""
    className="badge"
    width="36"
    height="36"
    src={"./icons/" + cats[i].icon + ".svg"}
  />
);
function Out({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a target="_blank" rel="noreferrer" href={href}>
      {children}
    </a>
  );
}
function Popup({
  close,
  children,
  label,
}: {
  close: () => void;
  children: ReactNode;
  label: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      el.close();
      document.body.style.overflow = "";
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={label}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="box">
        <button className="x" aria-label="关闭 / Close" onClick={close}>
          <Pixel name="close" />
        </button>
        {children}
      </div>
    </dialog>
  );
}
function Art({ item: p, t }: { item: Entry; t: Locale }) {
  const [bad, setBad] = useState(false);
  const src = p.id === "home" ? t(p.image, p.altImage) : p.image;
  if (!src || bad)
    return (
      <div className="readme">
        <span>
          {bad ? t("暂时无法载入原图", "Original unavailable") : "README.md"}
        </span>
        <strong>{bad ? p.en : p.readme}</strong>
        <small>{t("项目说明", "Project notes")}</small>
      </div>
    );
  return (
    <img
      className={"original " + p.id}
      alt={t(p.zh, p.en)}
      referrerPolicy="no-referrer"
      src={src}
      onError={() => setBad(true)}
    />
  );
}
function Avatar({ p }: { p: Entry }) {
  const [failed, hide] = useState(false);
  return failed || !p.avatar ? (
    <span className="avatar">{p.author.slice(0, 1)}</span>
  ) : (
    <img
      className="avatar"
      alt=""
      src={p.avatar}
      referrerPolicy="no-referrer"
      onError={() => hide(true)}
    />
  );
}
function Byline({ p, t, open }: { p: Entry; t: Locale; open: () => void }) {
  return (
    <button
      className="maker"
      onClick={open}
      aria-label={
        t("查看作者与作品 · ", "View creator and projects · ") + p.author
      }
    >
      <Avatar p={p} />
      <span>{p.author}</span>
    </button>
  );
}
function Creator({
  p,
  t,
  open,
}: {
  p: Entry;
  t: Locale;
  open: (entry: Entry) => void;
}) {
  const nominees = cats
    .flatMap((c) => c.entries)
    .filter((e) => e.profile === p.profile);
  const more = other.filter(
    (e) => p.source === "MakerWorld" && e.handle === p.handle,
  );
  return (
    <>
      <div className="makerTop">
        <Avatar p={p} />
        <div>
          <h2>{p.author}</h2>
          <Out href={p.profile}>
            @{p.handle} · {p.source} <Pixel name="link" />
          </Out>
        </div>
      </div>
      <h3>
        {t("2026 入围作品", "2026 nominations")} · {nominees.length}
      </h3>
      <div className="summary makerList">
        {nominees.map((x) => {
          const award = cats.find((c) => c.icon === x.category)!;
          return (
            <button key={x.id} onClick={() => open(x)}>
              {x.image ? (
                <img alt="" src={x.image} referrerPolicy="no-referrer" />
              ) : (
                icon(cats.indexOf(award))
              )}
              <span>
                <b>{t(x.zh, x.en)}</b>
                <small>{t(award.zh, award.en)}</small>
              </span>
              <em>{t("查看", "View")}</em>
            </button>
          );
        })}
      </div>
      {more.length > 0 && (
        <div className="rules">
          <h3>
            {t("其他 Beni 作品 · 不参评", "Other Beni projects · off ballot")}
          </h3>
          {more.map((x) => (
            <p key={x.url}>
              <Out href={x.url}>
                {t(x.zh, x.en)} <Pixel name="link" />
              </Out>
            </p>
          ))}
        </div>
      )}
    </>
  );
}
function EntryView({
  p,
  t,
  by,
  choose,
  ready,
  selected,
}: {
  p: Entry;
  t: Locale;
  by: () => void;
  choose: () => void;
  ready: boolean;
  selected: boolean;
}) {
  const [index, switchTo] = useState(0);
  const variant = p.variants[index];
  const image =
    variant?.image || (p.id === "home" ? t(p.image, p.altImage) : p.image);
  return (
    <>
      <h2>{t(p.zh, p.en)}</h2>
      {p.id === "christmas" && (
        <p className="caption">
          {t("MONDO Robotics 官方作品", "Official entry by MONDO Robotics")}
        </p>
      )}
      <div className="large">
        {p.id === "replica" ? (
          <video
            controls
            playsInline
            poster={p.image}
            preload="metadata"
            src={p.demo}
            aria-label={t("低成本复刻实机演示", "Replica in motion")}
          />
        ) : (
          <Art item={variant ? { ...p, image } : p} key={image} t={t} />
        )}
      </div>
      {variant && (
        <>
          <div
            className="variants"
            role="group"
            aria-label={t("切换镜片", "Choose lenses")}
          >
            {p.variants.map((v, i) => (
              <button
                key={v.url}
                aria-label={v.name}
                title={v.name}
                aria-pressed={i === index}
                onClick={() => switchTo(i)}
              >
                <img alt="" src={v.image} referrerPolicy="no-referrer" />
              </button>
            ))}
          </div>
          <small aria-live="polite">
            {index + 1} / {p.variants.length} · {variant.name} ·{" "}
            {t("六款合计一票", "One entry for all six designs")}
          </small>
        </>
      )}
      <p>{t(p.desc, p.english)}</p>
      <div className="credit">
        <Byline p={p} t={t} open={by} />{" "}
        <span>
          {p.source}
          {p.credit ? " · " + p.credit : ""}
        </span>
      </div>
      {p.demo && (
        <div className="demo">
          <Out href={p.demo}>
            ▶ {t(p.demoZh, p.demoEn)} <Pixel name="link" />
          </Out>
        </div>
      )}
      <div className="actions">
        <Out href={variant?.url || p.url}>
          {t("查看原项目", "Open project")} <Pixel name="link" />
        </Out>
        {image && <Out href={image}>{t("查看原图", "Source image")}</Out>}
        <button className="primary" disabled={!ready} onClick={choose}>
          {selected ? t("已选择", "Selected") : t("投给它", "Choose")}
        </button>
      </div>
    </>
  );
}

function TrialResults({
  t,
  tally,
  ballot,
  start,
}: {
  t: Locale;
  tally: Tally;
  ballot: Choice[];
  start: number;
}) {
  const [index, select] = useState(start);
  const award = cats[index];
  const { votes, total, winner } = tally[index];
  const ranking = votes
    .map((n, j) => ({
      n,
      id: award.entries[j]?.id || "none",
      label: award.entries[j]
        ? t(award.entries[j].zh, award.entries[j].en)
        : t("本届空缺", "No Award"),
    }))
    .sort((a, b) => b.n - a.n);
  return (
    <>
      <div
        className="resultTabs"
        role="group"
        aria-label={t("切换统计奖项", "Choose an award")}
      >
        {cats.map((cat, i) => (
          <button
            key={cat.icon}
            aria-pressed={i === index}
            aria-label={t(cat.zh, cat.en)}
            onClick={() => select(i)}
          >
            {icon(i)} 0{i + 1}
          </button>
        ))}
      </div>
      <div className="count">
        <h3>
          {t(award.zh, award.en)}{" "}
          <small>
            {total} {t("张有效票", "valid votes")}
          </small>
        </h3>
        {ranking.map(({ id, n, label }) => {
          const share = total ? (n * 100) / total : 0;
          return (
            <section key={id} className="resultRow">
              <div>
                <span>
                  {label}{" "}
                  {ballot[index]?.pick === id && (
                    <em>{t("我的票", "My vote")}</em>
                  )}
                </span>
                <b>
                  {n} {t("票", "")} · {+share.toFixed(1)}%
                </b>
              </div>
              <div className="track">
                <progress max={total || 1} value={n} aria-label={label} />
              </div>
            </section>
          );
        })}
        <p>
          {!total
            ? t("暂无有效票", "No valid votes yet")
            : winner < 0
              ? t("暂未过半", "No majority yet")
              : winner === award.entries.length
                ? t("目前「本届空缺」过半", "No Award currently has a majority")
                : t("目前过半 · ", "Currently over half · ") + ranking[0].label}
        </p>
        <small>
          {t(
            "金线标出 50%。这里只展示本轮试投进度。",
            "The gold line marks 50%. These are interim trial results.",
          )}
        </small>
      </div>
    </>
  );
}

function Rules({ t }: { t: Locale }) {
  return (
    <>
      <h2>{t("评选规则", "Voting rules")}</h2>
      <p className="callout">
        {t(
          "2026 试投 · 5 个奖项，28 件入围作品。正式投票尚未开启，试投结果不计入正式评选。",
          "2026 trial · 5 awards, 28 nominees. Official voting has not opened. Trial ballots do not count toward the awards.",
        )}
      </p>
      <div className="rules">
        <h3>{t("谁能入围？", "Who qualifies?")}</h3>
        <p>
          {t("候选作品来自 ", "Entries come from ")}
          <Out href={origin + "/blob/" + snapshot + "/readme.md"}>
            Awesome Beni
          </Out>
          {t(
            " 收录的项目。本轮有 27 件社区作品和 1 件官方作品，前两轮的草稿和选票均不带入。每奖入围数不限，同一作品只参加一项。同一作者的独立作品可以分别入围，系列换款合为一票。点封面看原作，点作者看更多作品。",
            " projects. This round includes 27 community projects and one official entry. Earlier drafts and ballots stay separate. There is no fixed shortlist size. Each project enters one category. A creator may enter distinct projects. Variants share one spot. Open a cover for source material or a creator for more work.",
          )}
        </p>
        <h3>{t("怎么投票？", "How do I vote?")}</h3>
        <p>
          {t(
            "每项可选一件作品。觉得都不够好，选「本届空缺」，这是一张有效票。不熟悉作品，或参与过制作，请选「跳过」，不计入有效票。",
            "Choose one entry or vote No Award if none deserve it. Skip a category if you are unsure or involved in the work. Skips do not count.",
          )}
        </p>
        <h3>{t("试投怎么计票？", "How are trial votes counted?")}</h3>
        <p>
          {t(
            "每个账号保留最后一次提交。试投时，作品获得该项超过一半的有效票才胜出。平票、无人过半或全员跳过，该项空缺。举例来说，三件作品各得 4、3、1 票，另有 2 票选空缺，则没有作品过半。",
            "Only your latest submission counts. This trial requires more than half the valid votes to win. A tie, no majority or no votes leaves the award vacant. With 4, 3 and 1 votes plus 2 for No Award, nobody wins.",
          )}
        </p>
        <p>
          {t(
            "草稿保存在当前浏览器。登录后提交会将 GitHub 数字 ID、选票、可选理由和提交时间保存在主办者个人 Cloudflare 账户的 D1 数据库。请勿填写个人信息。提交后只能查看汇总票数。",
            "Drafts stay in this browser. The organizer stores your GitHub numeric ID, ballot, optional notes and timestamp in their personal Cloudflare D1 account. Avoid personal details. Only totals appear in results.",
          )}
        </p>
        <h3>{t("借鉴了哪些奖项？", "Inspiration")}</h3>
        <p>
          <Out href="https://www.thehugoawards.org/the-voting-system/">
            Hugo Awards
          </Out>
          {t(" 的空缺票、", " · No Award, ")}
          <Out href="https://www.webbyawards.com/judging-process/">
            Webby Awards
          </Out>
          {t(" 的评委回避，以及", " · conflicts of interest, ")}
          <Out href="https://thegameawards.com/nominees">The Game Awards</Out>
          {t(
            " 的分项选票与最终确认。上面的单选过半规则是 ABAs 的试行方案。",
            " · category ballots and confirmation. The single-choice majority rule is an ABAs proposal.",
          )}
        </p>
      </div>
    </>
  );
}
export default function Awards({
  login,
  account,
  notice,
  cacheKey,
}: {
  login: boolean;
  account: string;
  notice: boolean;
  cacheKey: string;
}) {
  const [en, lang] = useState(false),
    t: Locale = (zh, eng) => (en ? eng : zh);
  const [idx, select] = useState(0),
    [arr, set] = useState<Choice[]>(blank),
    [panel, show] = useState<Panel | null>(null);
  const [saved, save] = useState<Saved | null>(null),
    [entry, preview] = useState<Entry | null>(null);
  const [ready, loaded] = useState(false),
    [problem, fail] = useState(""),
    [busy, spin] = useState(false),
    [tally, results] = useState<Tally>([]);
  const [offline, localFail] = useState(false);
  const menu = useRef<HTMLElement>(null);
  const voting = useRef<HTMLElement>(null);
  const active = cats[idx],
    pick = arr[idx].pick,
    done = arr.filter((x) => x.pick).length,
    votes = arr.filter(isVote).length;
  const changed =
    !saved || JSON.stringify(saved.answers) !== JSON.stringify(arr);
  const close = () => {
    if (!busy) {
      show(null);
      if (problem !== "load") fail("");
    }
  };
  useEffect(() => {
    let stop = false;
    try {
      lang(localStorage.getItem("aba-lang") === "en");
    } catch {}
    async function load() {
      try {
        const res = login
          ? null
          : await request("/ballot", { cache: "no-store" });
        if (res && !res.ok) throw Error();
        const original: Saved | null = res
          ? ((await res.json()) as { saved: Saved | null }).saved
          : null;
        if (stop) return;
        save(original);
        let draft, resume;
        try {
          draft = JSON.parse(localStorage.getItem(cacheKey) || "null");
        } catch {}
        if (!login)
          try {
            resume = JSON.parse(
              sessionStorage.getItem(round + ":continue") || "null",
            );
            sessionStorage.removeItem(round + ":continue");
          } catch {}
        if (
          resume?.time > Date.now() - 900000 &&
          valid(resume?.answers, true)
        ) {
          set(resume.answers);
          if (cats[resume.idx]) select(resume.idx);
          show("review");
        } else if (
          draft?.version === (original?.updated || 0) &&
          valid(draft?.answers, true)
        ) {
          set(draft.answers);
          if (cats[draft.idx]) select(draft.idx);
        } else if (original) set(original.answers);
        loaded(true);
      } catch {
        if (!stop) fail("load");
      }
    }
    load();
    return () => {
      stop = true;
    };
  }, [cacheKey, login]);
  useEffect(() => {
    document.documentElement.lang = en ? "en" : "zh-CN";
  }, [en]);
  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(
        cacheKey,
        JSON.stringify({ answers: arr, idx, version: saved?.updated || 0 }),
      );
    } catch {
      localFail(true);
    }
  }, [arr, idx, saved, ready, cacheKey]);
  const change = (id: string, reason = "") => {
    if (!ready || busy) return;
    set(arr.map((choice, i) => (i !== idx ? choice : { pick: id, reason })));
    if (problem !== "load") fail("");
  };
  const go = (i: number) => {
    close();
    select(i);
    requestAnimationFrame(() => {
      const el = menu.current;
      if (el && el.getBoundingClientRect().top <= 0)
        voting.current?.scrollIntoView({ block: "start" });
    });
  };
  const next = () => {
    let i = arr.findIndex((a, k) => !a.pick && k > idx);
    if (i === -1) i = arr.findIndex((a) => !a.pick);
    if (i === -1 || i === idx) show("review");
    else go(i);
  };
  const choiceName = (id: string, k: number) => {
    const x = cats[k].entries.find((e) => e.id === id);
    return x
      ? t(x.zh, x.en)
      : id === "none"
        ? t("本届空缺", "No Award")
        : id === "skip"
          ? t("已跳过", "Skipped")
          : t("尚未选择", "Undecided");
  };
  async function submit() {
    if (!ready || busy || !votes || done < 5 || login) return;
    spin(true);
    fail("");
    try {
      const res = await request("/ballot", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          round,
          answers: arr,
          previous: saved?.updated || 0,
        }),
      });
      if (res.status === 409) {
        show("conflict");
        return;
      }
      if (!res.ok) throw Error();
      const fresh: Saved = await res.json();
      save(fresh);
      set(fresh.answers);
      show("receipt");
    } catch {
      fail("save");
    } finally {
      spin(false);
    }
  }
  async function tallyVotes() {
    spin(true);
    fail("");
    try {
      const res = await request("/ballot?view=tally", { cache: "no-store" });
      if (!res.ok) throw Error();
      results(((await res.json()) as { tally: Tally }).tally);
      show("tally");
    } catch {
      fail("tally");
    } finally {
      spin(false);
    }
  }
  async function signIn() {
    spin(true);
    fail("");
    try {
      sessionStorage.setItem(
        round + ":continue",
        JSON.stringify({ answers: arr, idx, time: Date.now() }),
      );
      await startLogin();
    } catch {
      spin(false);
      fail("auth");
    }
  }
  const review = () => {
    fail(problem === "load" ? "load" : "");
    show("review");
  };
  const errorText =
    problem === "auth"
      ? t(
          "无法发起登录，请允许此页面使用浏览器存储。",
          "Allow browser storage before signing in.",
        )
      : problem === "load"
        ? t(
            "选票读取失败，请刷新重试。",
            "Could not load your ballot. Please reload.",
          )
        : problem === "save"
          ? t(
              "未能提交。已保留当前选择，请重试。",
              "Could not submit. Your choices are intact. Try again.",
            )
          : t("无法读取统计，请重试。", "Could not load results. Try again.");
  return (
    <>
      <header id="top">
        <div className="wrap bar">
          <a className="brand" href="#top" aria-label="Mondo Robotics · ABAs">
            <img
              src="./mondo.svg"
              width={110}
              height={25}
              alt="Mondo Robotics"
            />{" "}
            <span>ABAs</span>
          </a>
          <nav aria-label={t("工具", "Tools")}>
            <button className="plain" onClick={() => show("rules")}>
              {t("评选规则", "Rules")}
            </button>
            <button
              className="locale"
              onClick={() => {
                lang(!en);
                try {
                  localStorage.setItem("aba-lang", en ? "zh" : "en");
                } catch {}
              }}
              aria-label={t("Switch to English", "切换为中文")}
            >
              {en ? "中文" : "EN"}
            </button>
            <button className="primary ballot" onClick={review}>
              <Pixel name="ballot" />
              {t("我的选票", "My ballot")} <b>{done}/5</b>
            </button>
          </nav>
        </div>
      </header>
      <main>
        <section className="stage">
          <div className="wrap banner">
            <div className="mascot" aria-hidden="true">
              <i></i>
              <i></i>
              <i></i>
              <span className="laurel" />
              <img src="./beni.png" alt="" width={206} height={206} />
            </div>
            <h1>
              The Awesome
              <br />
              <strong>Beni Awards</strong>
              <sup>2026</sup>
            </h1>
            <div className="intro">
              <span>{t("试投版", "TRIAL")}</span>
              {t("5 个奖项 · 28 件入围", "5 awards · 28 nominees")}
            </div>
          </div>
        </section>
        <nav ref={menu} className="categories" aria-label={t("奖项", "Awards")}>
          <div className="wrap choices">
            {cats.map((cat, i) => (
              <button
                key={i}
                aria-label={t(cat.zh, cat.en)}
                className={idx === i ? "active" : ""}
                aria-current={idx === i ? "step" : undefined}
                onClick={() => go(i)}
              >
                <span className="ordinal" aria-hidden="true">
                  {arr[i].pick && arr[i].pick !== "skip" ? (
                    <Pixel name="ok" />
                  ) : (
                    "0" + (i + 1)
                  )}
                </span>
                <span className="wide-label">{t(cat.zh, cat.en)}</span>
                <span className="short-label">
                  {t(
                    [
                      "最佳耳朵",
                      "居然能跑",
                      "最佳造型",
                      "最佳配角",
                      "谁教的？",
                    ][i],
                    ["Ears", "It Works", "Style", "Parts", "Skills"][i],
                  )}
                </span>
              </button>
            ))}
          </div>
        </nav>
        <section ref={voting} className="wrap voting">
          <div className="awardTitle">
            <div>
              <h2>
                <img
                  className="trophy"
                  width="32"
                  height="32"
                  src="./cup.svg"
                  alt=""
                />
                {active.name}
              </h2>
              <p>
                <b className="nomCount">
                  {active.entries.length}
                  {t(" 件选 1", " · choose one")}
                </b>
                {t(active.q, active.eq)}
              </p>
            </div>
            <div className="progress">
              <div>
                <span>{t("评选进度", "Ballot progress")}</span>
                <b className="desktopProgress">{done} / 5</b>
                <b
                  className="mobileProgress"
                  aria-label={t("当前奖项", "Current award")}
                >
                  {idx + 1} / 5
                </b>
              </div>
              <div className="segments">
                {arr.map((v, k) => (
                  <i
                    className={
                      v.pick ? (v.pick === "skip" ? "skip" : "filled") : ""
                    }
                    key={k}
                  />
                ))}
              </div>
            </div>
          </div>
          {notice && (
            <p role="alert">
              {t(
                "GitHub 登录未完成或已过期。请在「我的选票」里重新登录。",
                "GitHub sign-in expired or was cancelled. Retry from My ballot.",
              )}
            </p>
          )}
          {problem === "load" && (
            <p role="alert">
              {errorText}{" "}
              <button onClick={() => location.reload()}>
                {t("重新加载", "Reload")}
              </button>
            </p>
          )}
          {offline && (
            <p role="alert">
              {t(
                "浏览器无法保存草稿，请在关闭网页前提交。",
                "Save before leaving. Browser draft storage is unavailable.",
              )}
            </p>
          )}
          <div
            className={"grid " + active.icon + " size-" + active.entries.length}
            key={idx}
          >
            {active.entries.map((p) => (
              <article key={p.id} className={pick === p.id ? "chosen" : ""}>
                <button
                  className="media"
                  aria-label={t("查看作品 ", "View entry ") + t(p.zh, p.en)}
                  onClick={() => {
                    preview(p);
                    show("entry");
                  }}
                >
                  <Art t={t} item={p} />
                  {p.id === "christmas" && (
                    <span className="tag">{t("官方作品", "Official")}</span>
                  )}
                  {p.variants.length > 0 && (
                    <span className="tag">{t("6 款镜片", "6 designs")}</span>
                  )}
                  {p.demo && (
                    <span className="tag">▶ {t(p.demoZh, p.demoEn)}</span>
                  )}
                  <span className="loupe">
                    <Pixel name="expand" />
                  </span>
                </button>
                <div className="cardBody">
                  <h3>
                    <button
                      onClick={() => {
                        preview(p);
                        show("entry");
                      }}
                    >
                      {t(p.zh, p.en)}
                    </button>
                  </h3>
                  <div className="credit">
                    <Byline
                      p={p}
                      t={t}
                      open={() => {
                        preview(p);
                        show("author");
                      }}
                    />
                    <Out href={p.url}>
                      {p.source} <Pixel name="link" />
                    </Out>
                  </div>
                  <p>{t(p.desc, p.english)}</p>
                  {p.demo && (
                    <div className="demo">
                      <Out href={p.demo}>
                        ▶ {t(p.demoZh, p.demoEn)} <Pixel name="link" />
                      </Out>
                    </div>
                  )}
                  <button
                    disabled={!ready}
                    className="voteBtn"
                    aria-label={t("投给 · ", "Choose · ") + t(p.zh, p.en)}
                    aria-pressed={pick === p.id}
                    onClick={() => change(pick === p.id ? "" : p.id)}
                  >
                    {pick === p.id ? (
                      <>
                        <Pixel name="ok" />
                        {t("已选择", "Selected")}
                      </>
                    ) : (
                      <>{t("投给它", "Choose")}</>
                    )}
                  </button>
                </div>
              </article>
            ))}
          </div>
          <div className={"controls" + (pick ? " hasPick" : "")}>
            <button
              disabled={!ready}
              aria-pressed={pick === "none"}
              className="none"
              onClick={() => change(pick === "none" ? "" : "none")}
            >
              <Pixel name="none" />
              {t("本届空缺", "No Award")}
              <small>{t(" · 计票", " · counts")}</small>
            </button>
            <button
              disabled={!ready}
              className="skipBtn"
              aria-pressed={pick === "skip"}
              onClick={() => change(pick === "skip" ? "" : "skip")}
            >
              {pick === "skip"
                ? t("已跳过", "Skipped")
                : t("跳过此项", "Skip this award")}
              <small>{t(" · 不计票", " · excluded")}</small>
            </button>
            <p className="info" aria-live="polite">
              {pick
                ? t("已选 · ", "Choice · ") + choiceName(pick, idx)
                : t("空缺计票，跳过不计票", "No Award counts. Skips don’t.")}
            </p>
            <button
              className="primary forward"
              onClick={() => (done === 5 || !pick ? review() : next())}
            >
              {done === 5 || !pick
                ? t("核对选票", "Review ballot")
                : t("下一奖项", "Next award")}
            </button>
          </div>
        </section>
      </main>
      <footer>
        <div className="wrap">
          <span>The Awesome Beni Awards · 2026</span>
          <Out href={origin}>
            Awesome Beni <Pixel name="link" />
          </Out>
        </div>
      </footer>
      {panel && (
        <Popup
          key={panel}
          close={close}
          label={
            panel === "rules"
              ? t("评选规则", "Rules")
              : panel === "author"
                ? entry?.author || ""
                : panel === "entry"
                  ? entry?.en || ""
                  : t("我的选票", "My ballot")
          }
        >
          {panel === "rules" && <Rules t={t} />}
          {panel === "author" && entry && (
            <Creator
              p={entry}
              t={t}
              open={(p) => {
                go(cats.findIndex((c) => c.icon === p.category));
                preview(p);
                show("entry");
              }}
            />
          )}
          {panel === "entry" && entry && (
            <EntryView
              p={entry}
              t={t}
              by={() => show("author")}
              ready={ready}
              selected={pick === entry.id}
              choose={() => {
                if (pick !== entry.id) change(entry.id);
                close();
              }}
            />
          )}
          {panel === "review" && (
            <>
              <h2>{t("我的选票", "My ballot")}</h2>
              <div className="identity">
                {login ? (
                  <>
                    <span>
                      {t(
                        "登录后可跨设备查看已提交的选票",
                        "Sign in to see your submitted ballot",
                      )}
                    </span>
                    <button disabled={busy} onClick={signIn}>
                      {t("GitHub 登录", "GitHub sign-in")}
                    </button>
                  </>
                ) : (
                  <>
                    <span>@{account}</span>
                    <button disabled={busy} onClick={logout}>
                      {t("退出登录", "Sign out")}
                    </button>
                  </>
                )}
              </div>
              <p className="caption">
                {t(
                  "试投版 · 点击任一奖项可修改。",
                  "Trial · Select a category to edit.",
                )}
              </p>
              <div className="summary">
                {cats.map((c, k) => (
                  <button key={k} onClick={() => go(k)}>
                    {icon(k)}
                    <span>
                      <b>{t(c.zh, c.en)}</b>
                      <small>{choiceName(arr[k].pick, k)}</small>
                    </span>
                    <em>
                      {arr[k].pick ? t("修改", "Edit") : t("去选择", "Choose")}
                    </em>
                  </button>
                ))}
              </div>
              <p>
                {done < 5
                  ? t(
                      "还有 " + (5 - done) + " 项未选择。可以逐项跳过。",
                      5 - done + " left. You can skip any category.",
                    )
                  : !votes
                    ? t(
                        "请至少投出一票，空缺也算。",
                        "At least one vote is needed. No Award counts.",
                      )
                    : t(
                        "有效票 " +
                          votes +
                          " 张，跳过 " +
                          (5 - votes) +
                          " 项。试投不计入正式评选。",
                        votes +
                          " valid, " +
                          (5 - votes) +
                          " skipped. Trial votes only.",
                      )}
              </p>
              {!login && changed && done === 5 && (
                <p className="caption">
                  {t(
                    "提交后，主办者将保存你的 GitHub 数字 ID、选票、理由和时间。",
                    "The organizer will store your GitHub ID, votes, notes and timestamp after submission.",
                  )}
                </p>
              )}
              {arr.some(isVote) && (
                <details className="reasons">
                  <summary>
                    {t("补充投票理由（选填）", "Add a note (optional)")}
                  </summary>
                  {arr.map(
                    (choice, i) =>
                      isVote(choice) && (
                        <label key={i} className="reason">
                          <span>
                            {t(cats[i].zh, cats[i].en)} ·{" "}
                            {choiceName(choice.pick, i)}
                          </span>
                          <input
                            maxLength={160}
                            disabled={busy || !ready}
                            value={choice.reason}
                            placeholder={t(
                              "写下这一票的理由",
                              "Why this choice?",
                            )}
                            onChange={(e) =>
                              set(
                                arr.map((v, k) =>
                                  k !== i
                                    ? v
                                    : { ...v, reason: e.target.value },
                                ),
                              )
                            }
                          />
                        </label>
                      ),
                  )}
                </details>
              )}
              {saved && changed && (
                <p className="caption">
                  {t(
                    "重新提交会替换之前的试投票。",
                    "Submitting again replaces the last trial ballot.",
                  )}
                </p>
              )}
              <div className="actions">
                {done < 5 ? (
                  <button
                    className="primary full"
                    onClick={() => go(arr.findIndex((x) => !x.pick))}
                  >
                    {t("继续评选", "Continue voting")}
                  </button>
                ) : login ? (
                  <button
                    className="primary full"
                    disabled={busy || !votes}
                    onClick={signIn}
                  >
                    {t("用 GitHub 登录并核对", "Review with GitHub")}
                  </button>
                ) : !changed ? (
                  <button
                    className="primary full"
                    onClick={() => show("receipt")}
                  >
                    {t("查看试投回执", "View receipt")}
                  </button>
                ) : (
                  <button
                    className="primary full"
                    disabled={!votes || busy || !ready}
                    onClick={submit}
                  >
                    {busy
                      ? t("提交中…", "Submitting…")
                      : saved
                        ? t("更新试投选票", "Update trial ballot")
                        : t("确认提交试投", "Submit trial ballot")}
                  </button>
                )}
              </div>
            </>
          )}
          {panel === "receipt" && saved && (
            <div className="receipt">
              <img src="./beni.png" width="96" height="96" alt="Beni" />
              <h2>
                <span className="medal">
                  <Pixel name="star" />
                </span>
                {t("试投已记录", "Ballot saved")}
              </h2>
              <div className="receiptList">
                {saved.answers.map((a, i) => (
                  <div key={i}>
                    <small>{t(cats[i].zh, cats[i].en)}</small>
                    <b>{choiceName(a.pick, i)}</b>
                  </div>
                ))}
              </div>
              <p>
                {t(
                  "这张试投票不会计入正式评选。",
                  "This ballot is separate from official voting.",
                )}
              </p>
              <small>
                {new Date(saved.updated).toLocaleString(en ? "en-US" : "zh-CN")}
              </small>
              <div className="actions">
                <button className="none" onClick={review}>
                  {t("修改选票", "Edit ballot")}
                </button>
                <button
                  className="primary"
                  disabled={busy}
                  onClick={tallyVotes}
                >
                  {t("查看试投统计", "View trial tally")}
                </button>
              </div>
            </div>
          )}
          {panel === "tally" && (
            <>
              <h2>{t("试投统计", "Trial tally")}</h2>
              <p className="caption">
                {t(
                  "仅含试投数据。空缺计入总票数，跳过不计。",
                  "Trial votes only. Skips excluded.",
                )}
              </p>
              {saved && tally.length === cats.length && (
                <TrialResults
                  t={t}
                  ballot={saved.answers}
                  tally={tally}
                  start={idx}
                />
              )}
            </>
          )}
          {panel === "conflict" && (
            <>
              <h2>{t("选票已有更新", "Your ballot has changed")}</h2>
              <p>
                {t(
                  "其他窗口已提交新选票。请刷新后重新核对。",
                  "A newer ballot exists. Reload and review before submitting.",
                )}
              </p>
              <button className="primary" onClick={() => location.reload()}>
                {t("刷新", "Reload")}
              </button>
            </>
          )}
          {problem && <p role="alert">{errorText}</p>}
        </Popup>
      )}
    </>
  );
}
