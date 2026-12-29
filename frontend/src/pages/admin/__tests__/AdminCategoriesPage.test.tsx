import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { CategoryRead } from '../../../api/types';
import { mockFetch, type MockRequest } from '../../../test/fetchMock';
import { categories, page } from '../../../test/fixtures';
import { renderWithProviders } from '../../../test/renderWithProviders';
import AdminCategoriesPage from '../AdminCategoriesPage';

const COUNTS: Record<string, number> = { '1': 5, '2': 3, '3': 2, '4': 0 };

function setup(extra: Parameters<typeof mockFetch>[0] = []) {
  const api = mockFetch([
    ...extra,
    { path: '/categories', body: categories },
    { path: '/products', body: (req: MockRequest) => page([], { total: COUNTS[req.query.get('category_id') ?? ''] ?? 0 }) },
  ]);
  const utils = renderWithProviders(<AdminCategoriesPage />, {
    route: '/admin/categories',
    path: '/admin/categories',
    auth: 'admin',
  });
  return { api, ...utils };
}

const newForm = () => screen.getByRole('form', { name: 'Новая категория' });

describe('AdminCategoriesPage', () => {
  it('lists categories with product counts (including hidden products)', async () => {
    const { api } = setup();
    expect(await screen.findByText('Всего: 4 категории')).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: '2 товара в категории «Аудио»' })).toHaveAttribute(
      'href',
      '/admin/products?category=3',
    );
    expect(api.callsTo('GET', '/products').every((c) => c.query.get('include_inactive') === 'true')).toBe(true);
  });

  it('creates a category with an auto-generated slug', async () => {
    const created: CategoryRead = {
      id: 9,
      name: 'Планшеты',
      slug: 'planshety',
      description: null,
      created_at: '2026-12-20T10:00:00Z',
    };
    const { user, api } = setup([{ method: 'POST', path: '/categories', status: 201, body: created }]);
    await screen.findByText('Всего: 4 категории');

    await user.type(within(newForm()).getByRole('textbox', { name: /^Название/ }), 'Планшеты');
    expect(within(newForm()).getByRole('textbox', { name: /^Slug/ })).toHaveValue('planshety');
    await user.click(within(newForm()).getByRole('button', { name: 'Добавить категорию' }));

    await waitFor(() => expect(api.callsTo('POST', '/categories')).toHaveLength(1));
    expect(api.callsTo('POST', '/categories')[0].body).toEqual({
      name: 'Планшеты',
      name_en: null,
      slug: 'planshety',
      description: null,
      description_en: null,
    });
    expect(await screen.findByText('Категория «Планшеты» добавлена')).toBeInTheDocument();
    // The form is reset for the next category.
    expect(within(newForm()).getByRole('textbox', { name: /^Название/ })).toHaveValue('');
  });

  it('maps a 409 duplicate slug onto the slug field', async () => {
    const { user } = setup([
      { method: 'POST', path: '/categories', status: 409, body: { detail: 'Category with this slug already exists' } },
    ]);
    await screen.findByText('Всего: 4 категории');
    await user.type(within(newForm()).getByRole('textbox', { name: /^Название/ }), 'Аудио 2');
    const slug = within(newForm()).getByRole('textbox', { name: /^Slug/ });
    await user.clear(slug);
    await user.type(slug, 'audio');
    await user.click(within(newForm()).getByRole('button', { name: 'Добавить категорию' }));

    expect(await screen.findByText('Категория с таким slug уже существует.')).toBeInTheDocument();
    expect(slug).toHaveAttribute('aria-invalid', 'true');
    expect(slug).toHaveFocus();
  });

  it('edits a category inline and sends only the changed fields', async () => {
    const { user, api } = setup([
      {
        method: 'PATCH',
        path: '/categories/3',
        body: (req: MockRequest) => ({ ...categories[0], ...(req.body as object) }),
      },
    ]);
    await user.click(await screen.findByRole('button', { name: 'Изменить категорию «Аудио»' }));
    const form = screen.getByRole('form', { name: 'Изменить категорию' });
    const name = within(form).getByRole('textbox', { name: /^Название/ });
    expect(name).toHaveValue('Аудио');
    expect(name).toHaveFocus();

    await user.type(name, ' и звук');
    // The slug of an existing category does not follow the name.
    expect(within(form).getByRole('textbox', { name: /^Slug/ })).toHaveValue('audio');
    await user.click(within(form).getByRole('button', { name: 'Сохранить' }));

    await waitFor(() => expect(api.callsTo('PATCH', '/categories/3')).toHaveLength(1));
    expect(api.callsTo('PATCH', '/categories/3')[0].body).toEqual({ name: 'Аудио и звук' });
    expect(await screen.findByText('Категория «Аудио и звук» сохранена')).toBeInTheDocument();
    expect(screen.getByRole('form', { name: 'Новая категория' })).toBeInTheDocument();
  });

  it('warns how many products lose their category before deleting', async () => {
    const { user, api } = setup([{ method: 'DELETE', path: '/categories/3', status: 204 }]);
    await screen.findByRole('link', { name: '2 товара в категории «Аудио»' });
    await user.click(screen.getByRole('button', { name: 'Удалить категорию «Аудио»' }));

    const dialog = screen.getByRole('alertdialog', { name: 'Удалить категорию «Аудио»?' });
    expect(dialog).toHaveTextContent('2 товара из этой категории не удалятся, но останутся без категории');
    expect(dialog).toHaveTextContent('Действие нельзя отменить.');
    expect(api.callsTo('DELETE', '/categories/3')).toHaveLength(0);

    await user.click(within(dialog).getByRole('button', { name: 'Удалить' }));
    await waitFor(() => expect(api.callsTo('DELETE', '/categories/3')).toHaveLength(1));
    expect(await screen.findByText('Категория «Аудио» удалена')).toBeInTheDocument();
  });
});
