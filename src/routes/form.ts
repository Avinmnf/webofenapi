import express, { Request, Response } from 'express';
import { graphqlRequest } from '../../lib/graphqlClient'; // مسیر واقعی را بررسی کنید

const router = express.Router();

// GET → دریافت لیست فرم‌ها یا submissions فرم خاص
// POST → ثبت submission یا ایجاد فرم
router.post('/', async (req: Request, res: Response) => {
  try {
    const { formId, fields, title } = req.body;

    // ثبت یک submission
    if (formId && fields) {
      // ایجاد یک شی برای ذخیره تمام فیلدها
      const normalized: Record<string, any> = {};
      for (const f of fields) normalized[f.label] = f.content;

      // تبدیل به JSON رشته‌ای (برای ذخیره در textarea)
      const payload = JSON.stringify(normalized);

      const mutation = `
        mutation CreateFormSubmission($data: FormSubmissionCreateInput!) {
          createFormSubmission(data: $data) {
            id
            data
            createdAt
            form { id title }
          }
        }
      `;

      const result = await graphqlRequest(mutation, {
        data: { data: payload, form: { connect: { id: formId } } },
      });

      return res.status(201).json({ success: true, submission: result.createFormSubmission });
    }

    // ایجاد فرم جدید
    if (fields && Array.isArray(fields) && fields.length > 0) {
      const createFormMutation = `
        mutation CreateForm($data: FormCreateInput!) {
          createForm(data: $data) { id title }
        }
      `;
      const formResult = await graphqlRequest(createFormMutation, { data: { title: title?.trim() || 'فرم بدون عنوان' } });
      const newFormId = formResult.createForm.id;

      const items = [];
      for (const f of fields) {
        const createItemMutation = `
          mutation CreateFormItem($data: FormItemCreateInput!) {
            createFormItem(data: $data) { id title label type content }
          }
        `;
        const itemResult = await graphqlRequest(createItemMutation, {
          data: {
            form: { connect: { id: newFormId } },
            title: f.label || f.content || 'بدون عنوان',
            label: f.label || '',
            type: f.type || 'text',
            content: f.content || '', // همه محتواها در content ذخیره شود
            ...(f.parentId ? { parent: { connect: { id: f.parentId } } } : {}),
          },
        });
        items.push(itemResult.createFormItem);
      }

      return res.status(200).json({ success: true, formId: newFormId, items });
    }

    return res.status(400).json({ success: false, error: 'اطلاعات کافی برای ثبت فرم یا submission ارسال نشده است' });
  } catch (err: any) {
    console.error('Failed to submit form:', err);
    return res.status(500).json({ success: false, error: err.message || 'Server error' });
  }
});


// POST → ثبت submission یا ایجاد فرم
router.post('/', async (req: Request, res: Response) => {
  try {
    const { formId, title, fields } = req.body;

    // ثبت یک submission
    if (formId && fields) {
      const normalized: Record<string, string> = {};
      for (const f of fields) normalized[f.label] = f.content;

      const payload = { fields, data: normalized };

      const mutation = `
        mutation CreateFormSubmission($data: FormSubmissionCreateInput!) {
          createFormSubmission(data: $data) {
            id
            data
            createdAt
            form { id title }
          }
        }
      `;

      const result = await graphqlRequest(mutation, {
        data: { data: JSON.stringify(payload), form: { connect: { id: formId } } },
      });

      return res.status(201).json({ success: true, submission: result.createFormSubmission });
    }

    // ایجاد فرم جدید
    if (fields && Array.isArray(fields) && fields.length > 0) {
      const createFormMutation = `
        mutation CreateForm($data: FormCreateInput!) {
          createForm(data: $data) { id title }
        }
      `;

      const formResult = await graphqlRequest(createFormMutation, { data: { title: title?.trim() || 'فرم بدون عنوان' } });
      const newFormId = formResult.createForm.id;

      const items = [];
      for (const f of fields) {
        const createItemMutation = `
          mutation CreateFormItem($data: FormItemCreateInput!) {
            createFormItem(data: $data) { id title label type content }
          }
        `;
        const itemResult = await graphqlRequest(createItemMutation, {
          data: {
            form: { connect: { id: newFormId } },
            title: f.label || f.content || 'بدون عنوان',
            type: f.type,
            label: f.label || '',
            content: f.type === 'textarea' ? f.content || '' : undefined,
            ...(f.parentId ? { parent: { connect: { id: f.parentId } } } : {}),
          },
        });
        items.push(itemResult.createFormItem);
      }

      return res.status(200).json({ success: true, formId: newFormId, items });
    }

    return res.status(400).json({ success: false, error: 'اطلاعات کافی برای ثبت فرم یا submission ارسال نشده است' });
  } catch (err: any) {
    console.error('Failed to submit form:', err);
    return res.status(500).json({ success: false, error: err.message || 'Server error' });
  }
});

export default router;
