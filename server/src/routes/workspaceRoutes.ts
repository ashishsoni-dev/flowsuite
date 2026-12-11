import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { authenticate, requireRole } from '../middleware/authMiddleware';
import { AppError } from '../utils/AppError';
import { getDashboardOverview } from '../services/dashboardService';
import {
  listProjects,
  createProject,
  updateProject,
  deleteProject,
} from '../services/projectService';
import {
  listTasks,
  createTask,
  updateTask,
  deleteTask,
} from '../services/taskService';
import {
  listCustomers,
  createCustomer,
  updateCustomer,
  deleteCustomer,
} from '../services/customerService';

const router = Router();
router.use(authenticate);

const projectSchema = z.object({
  name: z.string().min(2, 'Project name must be at least 2 characters').max(120),
  description: z.string().max(1000).nullable().optional(),
  status: z.enum(['PLANNING', 'IN_PROGRESS', 'REVIEW', 'COMPLETED', 'ARCHIVED']).optional(),
  customerId: z.string().uuid().nullable().optional(),
  assigneeIds: z.array(z.string().uuid()).optional(),
});

const taskCreateSchema = z.object({
  projectId: z.string().uuid('Valid projectId is required'),
  title: z.string().min(2, 'Task title must be at least 2 characters').max(200),
  description: z.string().max(1500).nullable().optional(),
  status: z.enum(['TODO', 'IN_PROGRESS', 'DONE']).optional(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH']).optional(),
  dueDate: z.string().nullable().optional(),
  assigneeId: z.string().uuid().nullable().optional(),
});

const taskUpdateSchema = taskCreateSchema.omit({ projectId: true }).partial();

const customerSchema = z.object({
  companyName: z.string().min(2, 'Company name is required').max(140),
  contactName: z.string().min(2, 'Contact name is required').max(120),
  contactEmail: z.string().email('Valid contact email is required'),
  phone: z.string().max(40).nullable().optional(),
  status: z.enum(['ACTIVE', 'INACTIVE', 'ARCHIVED']).optional(),
  notes: z.string().max(1500).nullable().optional(),
});

function parseBody<T>(schema: z.ZodSchema<T>, body: unknown): T {
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw AppError.badRequest(parsed.error.issues[0]?.message || 'Invalid request payload');
  }
  return parsed.data;
}

// --- Dashboard Overview ---
router.get('/dashboard', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = await getDashboardOverview(req.authUser!);
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

// --- Projects ---
router.get('/projects', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const status = req.query.status as
      | 'PLANNING'
      | 'IN_PROGRESS'
      | 'REVIEW'
      | 'COMPLETED'
      | 'ARCHIVED'
      | undefined;
    const projects = await listProjects(req.authUser!, status);
    res.status(200).json({ success: true, data: projects });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/projects',
  requireRole('OWNER', 'ADMIN', 'MANAGER'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const input = parseBody(projectSchema, req.body);
      const project = await createProject(req.authUser!, input);
      res.status(201).json({ success: true, data: project });
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/projects/:id',
  requireRole('OWNER', 'ADMIN', 'MANAGER'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const input = parseBody(projectSchema.partial(), req.body);
      const project = await updateProject(req.authUser!, String(req.params.id), input);
      res.status(200).json({ success: true, data: project });
    } catch (err) {
      next(err);
    }
  }
);

router.delete(
  '/projects/:id',
  requireRole('OWNER', 'ADMIN'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const deleted = await deleteProject(req.authUser!, String(req.params.id));
      res.status(200).json({ success: true, data: deleted });
    } catch (err) {
      next(err);
    }
  }
);

// --- Tasks ---
router.get('/tasks', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const tasks = await listTasks(req.authUser!, {
      projectId: req.query.projectId ? String(req.query.projectId) : undefined,
      status: req.query.status as 'TODO' | 'IN_PROGRESS' | 'DONE' | undefined,
      priority: req.query.priority as 'LOW' | 'MEDIUM' | 'HIGH' | undefined,
    });
    res.status(200).json({ success: true, data: tasks });
  } catch (err) {
    next(err);
  }
});

router.post('/tasks', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const input = parseBody(taskCreateSchema, req.body);
    const task = await createTask(req.authUser!, input);
    res.status(201).json({ success: true, data: task });
  } catch (err) {
    next(err);
  }
});

router.patch('/tasks/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const input = parseBody(taskUpdateSchema, req.body);
    const task = await updateTask(req.authUser!, String(req.params.id), input);
    res.status(200).json({ success: true, data: task });
  } catch (err) {
    next(err);
  }
});

router.delete(
  '/tasks/:id',
  requireRole('OWNER', 'ADMIN', 'MANAGER'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const deleted = await deleteTask(req.authUser!, String(req.params.id));
      res.status(200).json({ success: true, data: deleted });
    } catch (err) {
      next(err);
    }
  }
);

// --- Customers ---
router.get(
  '/customers',
  requireRole('OWNER', 'ADMIN', 'MANAGER'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const search = req.query.search ? String(req.query.search) : undefined;
      const customers = await listCustomers(req.authUser!.organizationId, search);
      res.status(200).json({ success: true, data: customers });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/customers',
  requireRole('OWNER', 'ADMIN', 'MANAGER'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const input = parseBody(customerSchema, req.body);
      const customer = await createCustomer(req.authUser!, input);
      res.status(201).json({ success: true, data: customer });
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/customers/:id',
  requireRole('OWNER', 'ADMIN', 'MANAGER'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const input = parseBody(customerSchema.partial(), req.body);
      const customer = await updateCustomer(req.authUser!, String(req.params.id), input);
      res.status(200).json({ success: true, data: customer });
    } catch (err) {
      next(err);
    }
  }
);

router.delete(
  '/customers/:id',
  requireRole('OWNER', 'ADMIN'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const deleted = await deleteCustomer(req.authUser!, String(req.params.id));
      res.status(200).json({ success: true, data: deleted });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
