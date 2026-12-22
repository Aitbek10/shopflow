import { createEvent, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Route } from 'react-router';
import { describe, expect, it } from 'vitest';
import { mockFetch } from '../../../test/fetchMock';
import { categories, categoryShort, makeProduct } from '../../../test/fixtures';
import { renderWithProviders } from '../../../test/renderWithProviders';
import AdminProductEditPage from '../AdminProductEditPage';
import { formatFileSize, isUploadedProductImage } from '../components/productImageModel';

const listRoute = <Route path="/admin/products" element={<h1>Список товаров</h1>} />;
const UPLOADED = '/api/v1/products/5/image?v=0123456789ab';

const product = makeProduct({
  id: 5,
  name: 'Ноутбук Aero 14',
  slug: 'aero-14',
  price: '79990.00',
  category: categoryShort('laptops'),
});

function renderEdit(auth: 'admin' | 'demoAdmin' = 'admin') {
  return renderWithProviders(<AdminProductEditPage />, {
    route: '/admin/products/5',
    path: '/admin/products/:id',
    auth,
    extraRoutes: listRoute,
  });
}

function pngFile(name = 'photo.png', size = 1024, type = 'image/png'): File {
  return new File([new Uint8Array(size)], name, { type });
}

const fileInput = () => screen.getByLabelText(/выберите файл/) as HTMLInputElement;

function drop(files: File[]) {
  const zone = screen.getByTestId('image-dropzone');
  const event = createEvent.drop(zone);
  Object.defineProperty(event, 'dataTransfer', { value: { files, types: ['Files'] } });
  fireEvent(zone, event);
}

function dragOver() {
  const zone = screen.getByTestId('image-dropzone');
  const event = createEvent.dragOver(zone);
  const dataTransfer = { types: ['Files'], dropEffect: 'move' };
  Object.defineProperty(event, 'dataTransfer', { value: dataTransfer });
  fireEvent(zone, event);
  return { prevented: event.defaultPrevented, dropEffect: dataTransfer.dropEffect };
}

describe('productImageModel', () => {
  it('recognises the uploaded photo of a product and formats sizes', () => {
    expect(isUploadedProductImage(UPLOADED, 5)).toBe(true);
    expect(isUploadedProductImage('/api/v1/products/5/image', 5)).toBe(true);
    expect(isUploadedProductImage(UPLOADED, 6)).toBe(false);
    expect(isUploadedProductImage('/api/v1/products/55/image?v=1', 5)).toBe(false);
    expect(isUploadedProductImage('/images/products/vega-14.svg', 5)).toBe(false);
    expect(isUploadedProductImage(null, 5)).toBe(false);
    expect(formatFileSize(900)).toBe('900 Б');
    expect(formatFileSize(1536)).toBe('1,5 КБ');
    expect(formatFileSize(2 * 1024 * 1024)).toBe('2 МБ');
  });
});

describe('AdminProductEditPage — product photo', () => {
  it('rejects SVG, other types and files over 2 MB on the client', async () => {
    const api = mockFetch([
      { path: '/categories', body: categories },
      { path: '/products/5', body: product },
    ]);
    renderEdit();
    await screen.findByRole('textbox', { name: /^Название/ });
    expect(fileInput()).toHaveAttribute('accept', 'image/png,image/jpeg,image/webp');

    drop([new File(['<svg/>'], 'logo.svg', { type: 'image/svg+xml' })]);
    expect(await screen.findByText('Выберите изображение в формате PNG, JPEG или WebP.')).toBeInTheDocument();
    expect(fileInput()).toHaveAttribute('aria-invalid', 'true');

    drop([pngFile('huge.png', 2 * 1024 * 1024 + 1)]);
    expect(await screen.findByText('Файл слишком большой: не более 2 МБ.')).toBeInTheDocument();

    drop([pngFile('a.png'), pngFile('b.png')]);
    expect(await screen.findByText('Перетащите один файл.')).toBeInTheDocument();

    expect(screen.queryByRole('button', { name: 'Загрузить фото' })).not.toBeInTheDocument();
    expect(api.callsTo('PUT', '/products/5/image')).toHaveLength(0);
  });

  it('never lets the browser open a file dropped on the photo area, even when it is read-only', async () => {
    mockFetch([
      { path: '/categories', body: categories },
      { path: '/products/5', body: product },
    ]);
    const { unmount } = renderEdit();
    await screen.findByRole('textbox', { name: /^Название/ });
    expect(dragOver()).toEqual({ prevented: true, dropEffect: 'copy' });
    unmount();

    renderEdit('demoAdmin');
    await screen.findByRole('textbox', { name: /^Название/ });
    expect(dragOver()).toEqual({ prevented: true, dropEffect: 'none' });
  });

  it('previews a picked file and uploads it with its content type', async () => {
    const saved = { ...product, image_url: UPLOADED };
    const api = mockFetch([
      { path: '/categories', body: categories },
      { path: '/products/5', body: product, once: true },
      { path: '/products/5', body: saved },
      { method: 'PUT', path: '/products/5/image', body: saved },
    ]);
    const { user } = renderEdit();
    await screen.findByRole('textbox', { name: /^Название/ });

    await user.upload(fileInput(), pngFile('aero.png', 1536));
    expect(await screen.findByText('aero.png')).toBeInTheDocument();
    expect(screen.getByText('1,5 КБ')).toBeInTheDocument();
    const preview = screen.getByRole('img', { name: 'Выбранное фото: aero.png' });
    expect(preview.getAttribute('src')).toMatch(/^data:image\/png;base64,/);

    await user.click(screen.getByRole('button', { name: 'Загрузить фото' }));
    await waitFor(() => expect(api.callsTo('PUT', '/products/5/image')).toHaveLength(1));
    expect(api.callsTo('PUT', '/products/5/image')[0].headers['content-type']).toBe('image/png');
    expect(await screen.findByText('Фото товара загружено')).toBeInTheDocument();
    // The URL field follows the server, so saving the form later keeps the new photo.
    expect(screen.getByRole('textbox', { name: /^Ссылка на изображение/ })).toHaveValue(UPLOADED);
    expect(screen.queryByText('aero.png')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Удалить фото' })).toBeInTheDocument();
  });

  it('shows a Russian error when the server rejects the file', async () => {
    mockFetch([
      { path: '/categories', body: categories },
      { path: '/products/5', body: product },
      {
        method: 'PUT',
        path: '/products/5/image',
        status: 415,
        body: { detail: 'Image content does not match its declared type' },
      },
    ]);
    const { user } = renderEdit();
    await screen.findByRole('textbox', { name: /^Название/ });
    await user.upload(fileInput(), pngFile());
    await user.click(await screen.findByRole('button', { name: 'Загрузить фото' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/не соответствует/i);
  });

  it('deletes the uploaded photo after a confirmation', async () => {
    const withPhoto = { ...product, image_url: UPLOADED };
    const api = mockFetch([
      { path: '/categories', body: categories },
      { path: '/products/5', body: withPhoto, once: true },
      { path: '/products/5', body: product },
      { method: 'DELETE', path: '/products/5/image', body: product },
    ]);
    const { user } = renderEdit();
    await user.click(await screen.findByRole('button', { name: 'Удалить фото' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Удалить фото товара?' });
    expect(api.callsTo('DELETE', '/products/5/image')).toHaveLength(0);
    await user.click(within(dialog).getByRole('button', { name: 'Удалить фото' }));

    await waitFor(() => expect(api.callsTo('DELETE', '/products/5/image')).toHaveLength(1));
    expect(await screen.findByText('Фото товара удалено')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: /^Ссылка на изображение/ })).toHaveValue('');
    expect(screen.queryByRole('button', { name: 'Удалить фото' })).not.toBeInTheDocument();
  });

  it('explains the placeholder for a hidden product with an uploaded photo', async () => {
    mockFetch([
      { path: '/categories', body: categories },
      { path: '/products/5', body: { ...product, is_active: false, image_url: UPLOADED } },
    ]);
    renderEdit();
    expect(await screen.findByText(/Товар скрыт с витрины/)).toBeInTheDocument();
  });

  it('uploads the picked photo right after creating a new product', async () => {
    const created = makeProduct({ id: 77, name: 'Колонка Wave', slug: 'kolonka-wave', price: '1990.00' });
    const api = mockFetch([
      { path: '/categories', body: categories },
      { method: 'POST', path: '/products', status: 201, body: created },
      { method: 'PUT', path: '/products/77/image', body: { ...created, image_url: '/api/v1/products/77/image?v=1' } },
    ]);
    const { user } = renderWithProviders(<AdminProductEditPage />, {
      route: '/admin/products/new',
      path: '/admin/products/new',
      auth: 'admin',
      extraRoutes: listRoute,
    });

    await user.type(screen.getByRole('textbox', { name: /^Название/ }), 'Колонка Wave');
    await user.type(screen.getByRole('textbox', { name: /^Цена/ }), '1990');
    await user.upload(fileInput(), pngFile('wave.webp', 2048, 'image/webp'));
    expect(await screen.findByText('Фото загрузится сразу после создания товара.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Создать товар' }));

    await waitFor(() => expect(api.callsTo('PUT', '/products/77/image')).toHaveLength(1));
    expect(api.callsTo('PUT', '/products/77/image')[0].headers['content-type']).toBe('image/webp');
    expect(await screen.findByText('Товар «Колонка Wave» создан')).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent('/admin/products');
  });

  it('warns when the product was created but its photo failed to upload', async () => {
    const created = makeProduct({ id: 78, name: 'Колонка Wave', slug: 'kolonka-wave', price: '1990.00' });
    mockFetch([
      { path: '/categories', body: categories },
      { method: 'POST', path: '/products', status: 201, body: created },
      { method: 'PUT', path: '/products/78/image', status: 413, body: { detail: 'Image is too large (max 2 MB)' } },
    ]);
    const { user } = renderWithProviders(<AdminProductEditPage />, {
      route: '/admin/products/new',
      path: '/admin/products/new',
      auth: 'admin',
      extraRoutes: listRoute,
    });
    await user.type(screen.getByRole('textbox', { name: /^Название/ }), 'Колонка Wave');
    await user.type(screen.getByRole('textbox', { name: /^Цена/ }), '1990');
    await user.upload(fileInput(), pngFile());
    await screen.findByText('Фото загрузится сразу после создания товара.');
    await user.click(screen.getByRole('button', { name: 'Создать товар' }));

    expect(await screen.findByText('Товар создан, но фото не загрузилось')).toBeInTheDocument();
    expect(screen.getByText('Изображение слишком большое: не более 2 МБ.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Открыть товар' })).toBeInTheDocument();
  });
});
