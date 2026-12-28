import type { Result, Choice, Status } from "../core/model";
// Serialized into an isolated world. Keep all runtime dependencies inside this function.
export async function probe(
  code: string,
  wanted: string,
  family: string,
  timeout = 13000,
  snapshotDoc?: Document,
): Promise<Result> {
  const doc = snapshotDoc ?? document;
  const blank = (status: Status, blocked = false): Result => ({
    sku: code,
    label: wanted,
    group: family,
    name: "",
    choices: [],
    eligibility: "POINTS_UNKNOWN",
    status,
    blocked,
  });
  const clean = (s: string) =>
    s
      .replace(/[\p{Cf}]/gu, "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 120);
  let visibleCache = new WeakMap<Element, boolean>();
  const visible = (e: Element) => {
    for (let p: Element | null = e; p; p = p.parentElement) {
      if (visibleCache.has(p)) return visibleCache.get(p)!;
      if (
        p.matches(
          "[hidden],[inert],[aria-hidden=true],script,style,template,noscript",
        )
      )
        return false;
      const style = snapshotDoc
        ? (p as HTMLElement).style
        : getComputedStyle(p);
      if (
        style.display === "none" ||
        style.visibility === "hidden" ||
        style.opacity === "0"
      )
        return false;
    }
    visibleCache.set(e, true);
    return true;
  };
  // Match a coupon restriction within its own text node. A separate
  // "Out of stock" notice beside a coupon still refers to the reward.
  const couponRestriction =
    /(?:coupon|voucher)(?:\s*\(\d+\))?\s*(?:is |has |was |: )?(?:already used|used|expired|(?:temporarily )?unavailable|not available|out of stock|not applied|not eligible|not applicable|exhausted)|(?:phiếu|mã) (?:giảm giá|ưu đãi) (?:đã dùng|đã sử dụng|đã hết hạn|không khả dụng|không áp dụng|đã hết hàng)/gi;
  const words = (
    root: Element,
    mode: "all" | "price" | "stock" | "offer" = "all",
  ) => {
    const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const parts: string[] = [];
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (
        node.textContent?.trim() &&
        node.parentElement &&
        (mode !== "offer" ||
          !node.parentElement.closest(
            "aside,nav,footer,[role=radiogroup],[role=dialog]",
          )) &&
        (mode !== "price" ||
          !node.parentElement.closest(
            's,del,strike,.line-through,[style*="line-through"],[role=radiogroup],[role=progressbar],select,aside,nav,h1,[role=dialog]',
          )) &&
        visible(node.parentElement)
      )
        parts.push(
          mode === "stock" || mode === "offer"
            ? node.textContent.replace(couponRestriction, " ").trim()
            : node.textContent.trim(),
        );
    }
    return parts.join(" ").replace(/\s+/g, " ");
  };
  function readCost(panel: Element, expected?: number, original?: number) {
    // A single panel may include both a list price and the current cost,
    // savings, and a points balance. Never concatenate neighboring numbers.
    const text = words(panel, "price").replace(/[\p{Cf}]/gu, "");
    const prices = new Set<number>();
    const discounts = new Set<number>();
    const inactive =
      text.search(couponRestriction) !== -1 ||
      /(?:no|\b0) (?:available )?coupons?\b|(?:coupon|voucher|(?:phiếu|mã) (?:giảm giá|ưu đãi))\s*\(\s*0\s*\)/i.test(
        text,
      );
    const isDiscount = (index: number, end: number) =>
      /(?:[-−–]|giảm|tiết kiệm|save)\s*$/i.test(
        text.slice(Math.max(0, index - 18), index),
      ) ||
      /^\s*(?:off\b|discount\b|:\s*redemption discount coupon\b)/i.test(
        text.slice(end),
      );
    const auxiliary = (index: number) =>
      /(?:saving|balance|you have|số dư|bạn có|need|cần thêm)\s*[:-]?\s*$/i.test(
        text.slice(Math.max(0, index - 40), index).trimEnd(),
      );
    for (const match of text.matchAll(
      /(?<![\d.,])(\d{1,3}(?:,\d{3})+|\d{1,3}(?:\.\d{3})+|\d{1,3}(?: \d{3})+|\d+)\s*(?:points?\b|pts?\b|điểm)/gi,
    )) {
      const amount = Number(match[1]!.replace(/\D/g, ""));
      if (!Number.isSafeInteger(amount)) continue;
      if (isDiscount(match.index, match.index + match[0].length)) {
        discounts.add(amount);
      } else if (!auxiliary(match.index)) prices.add(amount);
    }
    // The same coupon can appear both on the badge and in the applied
    // coupon row. Reconcile it once, and only with a visible final cost.
    const [discount] = discounts;
    const struck = Array.from(
      panel.querySelectorAll(
        "s,del,strike,.line-through,[style*='line-through']",
      ),
    ).filter(visible);
    const listText = struck.length === 1 ? words(struck[0]!) : "";
    const listPrice =
      /^(\d{1,3}(?:[,. ]\d{3})+|\d+)\s*(?:points?|pts?|điểm)?$/i.exec(
        listText,
      )?.[1];
    const crossed = listPrice
      ? Number(listPrice.replace(/\D/g, ""))
      : undefined;
    // A member price can already be below the catalog price. Use that
    // intermediate price only when the page also strikes it out.
    const base =
      crossed && crossed === expected
        ? crossed
        : (original ?? crossed ?? expected);
    const discounted =
      base && discount && discount < base ? base - discount : undefined;
    const applied =
      !inactive &&
      discounts.size === 1 &&
      discounted !== undefined &&
      prices.has(discounted) &&
      (expected === undefined || expected === base || expected === discounted);
    if (
      base &&
      ((expected && prices.has(expected) && base !== expected) || applied)
    )
      prices.delete(base);
    // Icon-only prices are accepted only when a standalone visible amount
    // matches the already verified SKU cost. A hidden cost is not evidence.
    if (
      !prices.size &&
      !discounts.size &&
      expected &&
      Array.from(
        text.matchAll(/(?<!\S)(\d{1,3}(?:[,. ]\d{3})+|\d+)(?=\s|$)/g),
      ).some(
        (m) =>
          !auxiliary(m.index) && Number(m[1]!.replace(/\D/g, "")) === expected,
      )
    )
      prices.add(expected);
    const [points] = prices;
    const conflict =
      prices.size > 1 ||
      (applied && crossed !== undefined && crossed !== base) ||
      (points !== undefined &&
        points !== base &&
        (discounts.size > 1 ||
          (inactive && discounts.size > 0) ||
          (discounts.size === 1 && base !== undefined && !applied)));
    return {
      points: prices.size === 1 ? points : undefined,
      ambiguous: conflict,
      discount: !conflict && applied ? discount : undefined,
      // A spent or unapplied coupon may leave a discounted price in the
      // initial page data. Require a visible return to the original amount.
      confirmedCost:
        !conflict && (applied || (inactive && points === original))
          ? points
          : expected,
    };
  }
  const disabled = (b: Element) =>
    !!b.closest(
      ":disabled,[disabled],[aria-disabled=true],[data-disabled]:not([data-disabled=false]),[inert]",
    ) ||
    (snapshotDoc ? (b as HTMLElement).style : getComputedStyle(b))
      .pointerEvents === "none";
  function data() {
    // Next can split an item list across several serialized text chunks.
    // Decode string literals only. Never run code from a page.
    const chunks: string[] = [];
    for (const script of doc.scripts) {
      if (script.src) continue;
      const source = script.textContent.trim();
      if (script.type === "application/json") {
        try {
          chunks.push(JSON.stringify(JSON.parse(source)) + "\n");
        } catch {
          continue;
        }
      } else if (source.startsWith("self.__next_f.push(")) {
        try {
          const chunk = JSON.parse(
            source.slice(source.indexOf("(") + 1, source.lastIndexOf(")")),
          );
          if (chunk[0] === 1 && typeof chunk[1] === "string")
            chunks.push(chunk[1]);
        } catch {
          continue;
        }
      }
    }
    const raw = chunks.join("");
    for (const found of raw.matchAll(
      /"items"\s*:\s*(\[\s*\{.*?\}\s*\])\s*[,}]/gs,
    )) {
      try {
        const list: unknown = JSON.parse(found[1]!);
        if (!Array.isArray(list) || !list.length || list.length > 50) continue;
        const group = list[0].group || list[0].id;
        const choices: Choice[] = [];
        for (const item of list) {
          if (
            typeof item.id !== "string" ||
            !/^[\w-]{1,64}$/.test(item.id) ||
            item.href !== "/redeem/sku/" + item.id ||
            (item.group || item.id) !== group ||
            (list.length > 1 &&
              (typeof item.denominationTitle !== "string" ||
                !item.denominationTitle.trim() ||
                item.denominationTitle === "$undefined"))
          )
            break;
          choices.push({
            sku: item.id,
            label:
              typeof item.denominationTitle === "string" &&
              item.denominationTitle !== "$undefined"
                ? clean(item.denominationTitle)
                : "",
            points:
              Number.isSafeInteger(item.price) && item.price > 0
                ? item.price
                : undefined,
          });
        }
        const current = list.find((i) => i.id === code);
        const prefix = raw.slice(
          Math.max(raw.lastIndexOf("\n", found.index) + 1, found.index - 2048),
          found.index,
        );
        const signed = Array.from(
          prefix.matchAll(/"isSignedIn"\s*:\s*(true|false)/g),
        ).at(-1)?.[1];
        if (
          choices.length === list.length &&
          current &&
          new Set(choices.map((c) => c.sku)).size === choices.length &&
          /^[\w-]{1,64}$/.test(group)
        )
          return {
            choices,
            group,
            original:
              Number.isSafeInteger(current.originalPrice) &&
              current.originalPrice > 0
                ? current.originalPrice
                : undefined,
            name: typeof current.title === "string" ? clean(current.title) : "",
            confirmed:
              signed === "true" &&
              current.isEligible !== false &&
              (current.isDisabled === false ||
                (current.isDisabled === "$undefined" &&
                  current.isEligible === true)),
            denied: current.isDisabled === true || current.isEligible === false,
            signedIn: signed === "true",
            disabled: current.isDisabled === true,
            // "$undefined" is common on public pages. Missing flags
            // cannot independently corroborate a disabled redemption.
            activeOffer:
              signed === "true" &&
              current.isEligible === true &&
              current.isDisabled === false,
            variable: current.isVariable === true,
            signedOut: signed === "false",
          };
      } catch {
        continue;
      }
    }
  }
  const start = Date.now();
  let clicked = false,
    last = "",
    since = start,
    priorPrice: number | undefined;
  let fallback: Result = { ...blank("UNKNOWN"), reason: "noProduct" };
  do {
    visibleCache = new WeakMap();
    const route = snapshotDoc
      ? code
      : /^\/redeem\/sku\/([\w-]+)\/?$/.exec(location.pathname)?.[1];
    if (
      (!snapshotDoc && location.origin !== "https://rewards.bing.com") ||
      !route
    )
      return blank("UNKNOWN");
    const meta = data();
    const headings = Array.from(
      doc.querySelectorAll("h1,[role=heading][aria-level='1']"),
    ).filter(visible);
    const heading =
      headings.find((h) => meta?.name && clean(words(h)) === meta.name) ??
      headings.find((h) => h.closest("main,[role=main]")) ??
      headings[0];
    const main =
      heading?.closest('div[id^="S:"],main,[role=main]') ||
      doc.querySelector("main,[role=main]") ||
      doc.body;
    const body = words(doc.body);
    if (
      /captcha|verify (?:your (?:identity|account)|you(?:'re| are) human)|access denied|unusual activity|account (?:is )?(?:locked|suspended)|xác minh (?:danh tính|tài khoản|bạn là người)|truy cập bị từ chối|hoạt động bất thường/i.test(
        body,
      ) ||
      doc.querySelector('iframe[src*="captcha" i]')
    )
      return blank("ERROR", true);
    if (/too many requests|quá nhiều yêu cầu/i.test(body))
      return blank("RATE_LIMITED");
    if (
      route !== code &&
      !meta?.choices.some((c) => c.sku === route) &&
      !(clicked && route === family)
    )
      return blank("UNKNOWN");
    const login =
      meta?.signedOut ||
      /not signed in|sign in (?:to|with|now)|please sign in|chưa đăng nhập|hãy đăng nhập|đăng nhập để/i.test(
        body,
      );
    const name = meta?.name || (heading ? clean(words(heading)) : "");
    const region =
      /not available in your (?:country|market|region)|unavailable in (?:your|this) region|không (?:khả dụng|có sẵn) (?:ở|tại|trong) (?:khu vực|quốc gia|thị trường)/i.test(
        body,
      );
    if (!name && (login || region))
      fallback = blank(login ? "LOGIN_REQUIRED" : "REGION_UNAVAILABLE");
    if (name) {
      // Other widgets (recommendations, balance, etc.) load independently.
      // Only a pending offer control or its busy container blocks the reading.
      const loadingControl = (control: Element) =>
        !!control.closest('[aria-busy="true"]') ||
        Array.from(
          control.querySelectorAll(
            '[aria-busy="true"],[role="progressbar"]:not([aria-valuenow])',
          ),
        ).some(visible);
      const buttons = Array.from(
        main.querySelectorAll("button,a,[role=button],input[type=submit]"),
      ).filter(
        (b) =>
          visible(b) &&
          [
            words(b),
            b.getAttribute("aria-label"),
            b.getAttribute("value"),
          ].some(
            (t) =>
              t &&
              /^(redeem(?: now)?|quy đổi ngay|đổi (?:thưởng )?ngay|đổi thưởng)$/i.test(
                t.trim(),
              ),
          ),
      );
      const isOption = (node: HTMLElement) => {
        const group = node.closest("[role=radiogroup],fieldset,select");
        const context = [
          node.getAttribute("aria-label"),
          group?.getAttribute("aria-label"),
          group?.querySelector("legend")?.textContent,
          node instanceof HTMLInputElement || node instanceof HTMLSelectElement
            ? node.labels?.[0]?.textContent
            : node.textContent,
        ].join(" ");
        return (
          visible(node) &&
          !node.closest("[role=dialog]") &&
          !/coupon|discount|apply code|phiếu giảm|mã giảm|áp dụng mã/i.test(
            context,
          )
        );
      };
      const selectors = Array.from(
        main.querySelectorAll<HTMLElement>(
          "[role=radiogroup] button[aria-pressed],[role=radiogroup] [role=radio],input[type=radio]",
        ),
      ).filter(isOption);
      const select = Array.from(main.querySelectorAll("select")).find(isOption);
      const options = select ? Array.from(select.options) : selectors;
      const labels = options.map((o) =>
        clean(
          o instanceof HTMLInputElement
            ? o.labels?.[0]?.textContent || o.value
            : o.textContent || o.getAttribute("aria-label") || "",
        ),
      );
      const selected = options.filter((o) =>
        o instanceof HTMLOptionElement
          ? o.selected
          : o instanceof HTMLInputElement
            ? o.checked
            : o.matches("[aria-pressed=true],[aria-checked=true]"),
      );
      const busy =
        (!snapshotDoc && doc.readyState === "loading") ||
        !!heading?.closest('[aria-busy="true"]') ||
        (select && loadingControl(select)) ||
        selected.some(loadingControl);
      const actionBusy = buttons.some(loadingControl);
      const chosen =
        selected.length === 1
          ? labels[options.indexOf(selected[0]!)] || ""
          : "";
      const target =
        wanted || meta?.choices.find((c) => c.sku === code)?.label || chosen;
      const choices =
        !labels.length && meta
          ? meta.choices
          : labels.filter(Boolean).map(
              (label) =>
                meta?.choices.find((c) => c.label === label) ?? {
                  sku: code,
                  label,
                },
            );
      const area = words(main, "stock");
      // Exclude balances, progress indicators and unrelated offers outside the purchase panel.
      let panel = heading?.parentElement;
      while (
        panel &&
        panel !== main &&
        !(buttons.length === 1 && panel.contains(buttons[0]!))
      )
        panel = panel.parentElement;
      const expected = meta?.choices.find(
        (c) => c.sku === code && c.label === target,
      );
      const { points, ambiguous, discount, confirmedCost } = readCost(
        panel || main,
        expected?.points,
        meta?.original,
      );
      const img =
        doc.querySelector<HTMLMetaElement>('meta[property="og:image"]')
          ?.content ||
        main.querySelector("img")?.src ||
        "";
      const image = img.match(
        /^https:\/\/bing\.com\/th\?id=OMR\.Redeem\.[\w.-]+&pid=Rewards(?=&|$)/,
      )?.[0];
      const record: Result = {
        ...blank("UNKNOWN"),
        group: meta?.group || family,
        name,
        image,
        choices,
        label: target,
        points: undefined,
      };
      const matches =
        (!options.length &&
          (!target || (meta?.choices.length === 1 && !!expected)) &&
          !Array.from(
            main.querySelectorAll<HTMLElement>(
              "[role=radiogroup],[role=combobox]",
            ),
          ).some(isOption)) ||
        (!!target &&
          chosen === target &&
          labels.filter((l) => l === target).length === 1);
      const verified =
        matches &&
        (!meta || !!expected) &&
        (!meta ||
          route === code ||
          route === family ||
          route === meta.group ||
          clicked);
      const expectedPoints = confirmedCost;
      record.reason = !heading
        ? "noProduct"
        : busy
          ? "stillLoading"
          : !verified
            ? "wrongOption"
            : "noStockSignal";
      if (
        /something went wrong|temporarily unavailable|unable to load|service unavailable|try again later/i.test(
          area,
        )
      )
        record.status = "ERROR";
      else if (login || region)
        record.status = login ? "LOGIN_REQUIRED" : "REGION_UNAVAILABLE";
      else if (!heading || busy) {
        record.status = "UNKNOWN";
      } else if (
        !actionBusy &&
        !snapshotDoc &&
        !matches &&
        !clicked &&
        target &&
        chosen &&
        labels.filter((l) => l === target).length === 1 &&
        (!meta || !!expected)
      ) {
        const index = labels.indexOf(target),
          option = options[index];
        if (!option) return blank("UNKNOWN");
        if (
          !disabled(option) &&
          !option.closest("a,[role=link]") &&
          !/(redeem|quy đổi|đổi ngay|confirm|coupon|discount|giảm giá|áp dụng)/i.test(
            target + " " + option.getAttribute("aria-label"),
          ) &&
          doc.readyState === "complete" &&
          Date.now() - start >= 450
        ) {
          if (
            select &&
            !select.form?.hasAttribute("onchange") &&
            !disabled(select)
          ) {
            select.selectedIndex = index;
            select.dispatchEvent(new Event("change", { bubbles: true }));
          } else if (
            !select &&
            (option instanceof HTMLInputElement ||
              option.getAttribute("type") === "button" ||
              (!option.closest("form") && option.tagName === "BUTTON"))
          )
            option.click();
          clicked = true;
          priorPrice = points;
          last = "";
        }
      } else if (verified) {
        const out =
          /restocking|out of stock|not in stock|sold out|back soon|tạm hết|hết hàng|không còn hàng|đang (?:bổ sung|nhập thêm)|sớm có lại/i.test(
            area,
          );
        const offer = panel || main;
        const offerText = words(offer, "offer");
        const poor =
          /not enough (?:points|pts)|insufficient (?:points|pts)|(?:don['’]t|do not) have enough (?:rewards? )?(?:points|pts)|need [\d,. ]+ more (?:points|pts)|(?:không|chưa) đủ điểm|cần thêm [\d,. ]+ điểm/i.test(
            offerText,
          );
        // Only standalone inventory notices in the purchase panel count.
        // Don't match an FAQ like "when this item is back in stock".
        const inStock = Array.from(
          offer.querySelectorAll(
            "p,span,div,strong,[role=status],[role=alert]",
          ),
        ).some(
          (node) =>
            !node.closest(
              "aside,nav,footer,dialog,[role=dialog],[role=radiogroup],button,a,[aria-busy=true]",
            ) &&
            node.childElementCount === 0 &&
            visible(node) &&
            /^(?:(?:this )?(?:reward|item) is )?(?:in stock|back in stock|available now|available for redemption|còn hàng|đang có hàng|có hàng|đã có hàng trở lại)[.!]?$/i.test(
              node.textContent.trim(),
            ),
        );
        const enabled =
          buttons.length === 1 &&
          !disabled(buttons[0]!) &&
          !buttons[0]!.closest("[aria-busy=true]");
        const mismatch =
          expectedPoints !== undefined &&
          points !== undefined &&
          expectedPoints !== points;
        const confirmedOut = out && !inStock && buttons.every(disabled);
        const changing =
          clicked &&
          !(confirmedOut && expected && !points) &&
          (!points || (priorPrice === points && !expected) || mismatch);
        if (!changing) {
          if (poor && !actionBusy) record.eligibility = "INSUFFICIENT_POINTS";
          // A disabled button and a shortage alone do not establish
          // inventory. Require independent evidence for this exact SKU.
          const shortageWithStock =
            poor &&
            buttons.length === 1 &&
            !meta?.disabled &&
            (inStock ||
              (disabled(buttons[0]!) &&
                meta?.activeOffer &&
                expected?.points &&
                points === expectedPoints));
          if (confirmedOut) record.status = "OUT_OF_STOCK";
          else if (actionBusy) record.reason = "stillLoading";
          else if (meta?.variable) record.reason = "missingEvidence";
          else if (mismatch || ambiguous) record.reason = "priceConflict";
          else if (!points) record.reason = "priceUnclear";
          else if (
            snapshotDoc &&
            (!meta?.signedIn ||
              !expected?.points ||
              points !== expectedPoints ||
              (!meta.confirmed && !poor))
          )
            record.reason = "missingEvidence";
          else if (
            !out &&
            (poor ? shortageWithStock : enabled && !meta?.denied) &&
            points > 0 &&
            !/sign in|đăng nhập|unavailable|not available|không khả dụng|try again|something went wrong|đã xảy ra lỗi/i.test(
              area,
            )
          ) {
            record.status = "AVAILABLE";
            if (!poor) record.eligibility = "SUFFICIENT_POINTS";
          }
        } else record.reason = "priceUnclear";
      }
      // The coupon is a quote for this option at this check only. A check
      // never spends a coupon or establishes eligibility for another item.
      if (
        verified &&
        (record.status === "AVAILABLE" ||
          (record.status === "UNKNOWN" &&
            record.eligibility === "INSUFFICIENT_POINTS" &&
            record.reason === "noStockSignal")) &&
        !ambiguous &&
        points &&
        (expectedPoints === undefined || expectedPoints === points)
      ) {
        record.points = points;
        record.discount = discount;
      } else if (
        record.status === "OUT_OF_STOCK" ||
        record.status === "LOGIN_REQUIRED"
      ) {
        record.points =
          expected && meta?.original
            ? meta.original
            : discount || ambiguous
              ? undefined
              : (expected?.points ?? (verified ? points : undefined));
      }
      if (expected && verified) {
        record.choices = choices.map((c) =>
          c.sku === code && c.label === target
            ? { ...c, points: record.points }
            : c,
        );
      }
      if (record.status !== "UNKNOWN") delete record.reason;
      else if (
        record.reason === "noStockSignal" &&
        record.eligibility === "INSUFFICIENT_POINTS"
      )
        record.reason = "pointsOnly";
      if (snapshotDoc) return record;
      const snapshot = JSON.stringify(record);
      const stable =
        snapshot === last &&
        Date.now() - since >= 900 &&
        doc.readyState === "complete";
      fallback = {
        ...record,
        status: "UNKNOWN",
        reason: record.reason ?? "stillLoading",
        points: undefined,
        discount: undefined,
        eligibility:
          record.status === "UNKNOWN" && stable
            ? record.eligibility
            : "POINTS_UNKNOWN",
      };
      if (snapshot !== last) {
        last = snapshot;
        since = Date.now();
      } else if (
        stable &&
        (record.status !== "UNKNOWN" || record.reason === "pointsOnly")
      )
        return record;
    } else {
      last = "";
    }
    if (snapshotDoc) return fallback;
    await new Promise((resolve) => setTimeout(resolve, 300));
  } while (Date.now() - start < timeout);
  return fallback;
}
