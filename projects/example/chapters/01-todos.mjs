// One chapter = one video. Each step: `say` is narrated, `do` runs while the narration plays.
export default {
  id: '01-todos', file: '01 - Managing your to-dos', persona: null,
  card: { kicker: 'Example · 1 of 1', title: 'Managing your to-dos', sub: 'Add, complete and filter tasks' },
  cardHold: 3.5,
  steps: [
    { say: 'This is the to-do list. Everything you need to remember lives on this one page.',
      do: async (h) => { await h.goto('/'); await h.sleep(800); await h.highlight(h.page.getByRole('heading', { name: 'todos' }).or(h.page.locator('h1')).first(), 2500); } },
    { say: 'To add a task, type it in the box at the top and press Enter. Let\'s add three things for this week: the team offsite, the weekly update, and a design review.',
      do: async (h) => {
        const box = h.page.getByPlaceholder('What needs to be done?');
        for (const t of ['Book the team offsite', 'Send the weekly update', 'Review the new designs']) {
          await h.type(box, t, { delay: 40 }); await h.page.keyboard.press('Enter'); await h.sleep(250);
        }
      } },
    { say: 'When you finish something, tick the circle next to it. The task is crossed out, and the counter at the bottom goes down.',
      do: async (h) => {
        await h.sleep(600);
        await h.click(h.page.getByTestId('todo-item').filter({ hasText: 'Send the weekly update' }).getByRole('checkbox'));
        await h.sleep(900);
        await h.highlight(h.page.getByTestId('todo-count'), 2500);
      } },
    { say: 'Use the filters to focus. Active shows only what is still pending, and Completed shows what is done.',
      do: async (h) => {
        await h.sleep(500);
        await h.click(h.page.getByRole('link', { name: 'Active' })); await h.sleep(1600);
        await h.click(h.page.getByRole('link', { name: 'Completed' })); await h.sleep(1600);
        await h.click(h.page.getByRole('link', { name: 'All' }));
      }, gap: 0.6 },
  ],
};
