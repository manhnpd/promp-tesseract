/*
 * Mobile audit follow-ups:
 * - Dashboard, settings, and batch are exercised here through their anonymous
 *   middleware redirect. Add a seeded authenticated session to cover their full
 *   data states (including long prompt names, generated batch results, and API keys).
 * - The quality radar only renders after a successful AI response. Add a mocked
 *   enhance response and visual snapshot coverage for label collisions at 375px.
 * - The mobile menu's authenticated sign-out label currently renders the literal
 *   translation key; fix it when authenticated mobile-menu coverage is added.
 * - The pricing comparison is safely contained in a horizontal scroller, but a
 *   stacked comparison would be easier to read without swiping on 375px screens.
 * - The landing feature grid currently repeats two translated cards and emits
 *   duplicate React-key warnings; replace them with distinct feature content.
 * - Payment-banner and dashboard-pagination controls remain below the preferred
 *   44px mobile tap target and should be enlarged in a focused accessibility pass.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';

interface MobilePage {
  name: string;
  path: string;
  protected?: boolean;
  mainCta: (page: Page) => Locator;
}

const pages: MobilePage[] = [
  {
    name: 'landing and enhance workspace',
    path: '/',
    mainCta: (page) =>
      page.getByRole('button', { name: /Optimize prompt|Tối ưu prompt/i }).first(),
  },
  {
    name: 'dashboard',
    path: '/dashboard',
    protected: true,
    mainCta: loginCta,
  },
  {
    name: 'settings',
    path: '/settings',
    protected: true,
    mainCta: loginCta,
  },
  {
    name: 'pricing',
    path: '/pricing',
    mainCta: (page) => page.getByRole('link', { name: /Bắt đầu miễn phí/i }).first(),
  },
  {
    name: 'login',
    path: '/login',
    mainCta: loginCta,
  },
  {
    name: 'signup',
    path: '/signup',
    mainCta: (page) => page.getByRole('button', { name: /^Đăng ký$/ }).last(),
  },
  {
    name: 'batch',
    path: '/batch',
    protected: true,
    mainCta: loginCta,
  },
];

function loginCta(page: Page) {
  return page.getByRole('button', { name: /^Đăng nhập$/ }).last();
}

async function expectNoHorizontalScroll(page: Page) {
  const measurements = await page.evaluate(() => {
    const root = document.documentElement;
    const body = document.body;

    return {
      viewportWidth: root.clientWidth,
      documentWidth: Math.max(root.scrollWidth, body.scrollWidth),
    };
  });

  expect(
    measurements.documentWidth,
    `document width ${measurements.documentWidth}px exceeds the ${measurements.viewportWidth}px viewport`,
  ).toBeLessThanOrEqual(measurements.viewportWidth + 1);
}

async function expectNoOverlappingText(page: Page) {
  const overlaps = await page.evaluate(() => {
    const textSelector = [
      'h1',
      'h2',
      'h3',
      'h4',
      'h5',
      'h6',
      'p',
      'a',
      'button',
      'label',
      'legend',
      'li',
      'code',
      'pre',
      'td',
      'th',
      'span',
      'strong',
      'em',
    ].join(',');

    const positionedAncestor = (element: Element) => {
      let current: Element | null = element;
      while (current && current !== document.documentElement) {
        const position = window.getComputedStyle(current).position;
        if (position === 'fixed' || position === 'sticky') return current;
        current = current.parentElement;
      }
      return null;
    };

    const candidates = Array.from(document.querySelectorAll<HTMLElement>(textSelector))
      .filter((element) => {
        const text = element.textContent?.replace(/\s+/g, ' ').trim();
        if (!text || element.closest('[aria-hidden="true"]')) return false;
        const closedDetails = element.closest('details:not([open])');
        if (closedDetails && !element.closest('summary')) return false;
        if (
          Array.from(element.children).some(
            (child) => child.matches(textSelector) && child.textContent?.trim(),
          )
        ) {
          return false;
        }

        const style = window.getComputedStyle(element);
        const rect = element.getBoundingClientRect();
        return (
          style.display !== 'none' &&
          style.visibility !== 'hidden' &&
          Number(style.opacity) > 0 &&
          rect.width > 1 &&
          rect.height > 1
        );
      })
      .map((element) => ({
        element,
        text: element.textContent?.replace(/\s+/g, ' ').trim().slice(0, 80) ?? '',
        overlay: positionedAncestor(element),
        rects: Array.from(element.getClientRects()),
      }));

    const collisions: string[] = [];
    for (let firstIndex = 0; firstIndex < candidates.length; firstIndex += 1) {
      const first = candidates[firstIndex];
      for (let secondIndex = firstIndex + 1; secondIndex < candidates.length; secondIndex += 1) {
        const second = candidates[secondIndex];

        if (
          first.element.contains(second.element) ||
          second.element.contains(first.element) ||
          (first.overlay !== second.overlay && (first.overlay || second.overlay))
        ) {
          continue;
        }

        const collides = first.rects.some((firstRect) =>
          second.rects.some((secondRect) => {
            const overlapWidth =
              Math.min(firstRect.right, secondRect.right) -
              Math.max(firstRect.left, secondRect.left);
            const overlapHeight =
              Math.min(firstRect.bottom, secondRect.bottom) -
              Math.max(firstRect.top, secondRect.top);
            return overlapWidth > 2 && overlapHeight > 2;
          }),
        );

        if (collides) {
          collisions.push(`"${first.text}" overlaps "${second.text}"`);
          if (collisions.length === 5) return collisions;
        }
      }
    }

    return collisions;
  });

  expect(overlaps, overlaps.join('\n')).toEqual([]);
}

for (const mobilePage of pages) {
  test(`${mobilePage.name} fits an iPhone X viewport`, async ({ page }) => {
    await page.goto(mobilePage.path, { waitUntil: 'domcontentloaded' });

    if (mobilePage.protected) {
      await expect(page).toHaveURL((url) => {
        return url.pathname === '/login' && url.searchParams.get('next') === mobilePage.path;
      });
    }

    await expect(page.locator('main')).toBeVisible();
    await expectNoHorizontalScroll(page);
    await expectNoOverlappingText(page);

    const mainCta = mobilePage.mainCta(page);
    await expect(mainCta).toBeVisible();
    await mainCta.scrollIntoViewIfNeeded();
    await expect(mainCta).toBeInViewport();
  });
}
