import { Request, Response, NextFunction } from 'express';
import { prisma } from '../lib/prisma';
import { verifyAccessToken, WorkspaceRole } from '../lib/jwt';

export interface AuthenticatedUser {
  id: string;
  email: string;
  fullName: string;
  organizationId: string;
  role: WorkspaceRole;
}

declare global {
  namespace Express {
    interface Request {
      authUser?: AuthenticatedUser;
    }
  }
}

export async function authenticate(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'Missing or invalid Bearer token.', statusCode: 401 },
      });
      return;
    }

    const token = authHeader.slice('Bearer '.length).trim();
    const payload = verifyAccessToken(token);

    const membership = await prisma.membership.findFirst({
      where: {
        userId: payload.sub,
        organizationId: payload.organizationId,
      },
    });

    if (!membership) {
      res.status(401).json({
        success: false,
        error: { code: 'INVALID_SESSION', message: 'Workspace membership not found.', statusCode: 401 },
      });
      return;
    }

    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, email: true, fullName: true },
    });

    if (!user) {
      res.status(401).json({
        success: false,
        error: { code: 'INVALID_SESSION', message: 'Authenticated user not found.', statusCode: 401 },
      });
      return;
    }

    req.authUser = {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      organizationId: membership.organizationId,
      role: membership.role as WorkspaceRole,
    };

    next();
  } catch {
    res.status(401).json({
      success: false,
      error: { code: 'UNAUTHORIZED', message: 'Access token is invalid or expired.', statusCode: 401 },
    });
  }
}

export function requireRole(...allowedRoles: Array<WorkspaceRole>) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'Authentication required.', statusCode: 401 },
      });
      return;
    }

    if (!allowedRoles.includes(req.authUser.role)) {
      res.status(403).json({
        success: false,
        error: {
          code: 'FORBIDDEN',
          message: `Role ${req.authUser.role} is not permitted to perform this action.`,
          statusCode: 403,
        },
      });
      return;
    }

    next();
  };
}
