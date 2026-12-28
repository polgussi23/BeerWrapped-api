import express from 'express';
import groupsController from '../controllers/groups.controller.js';
import { authenticateToken, authorizeSelf } from '../middlewares/auth.middleware.js';
import { requireGroupMember, requireMeetupInGroup } from '../middlewares/groups.middleware.js';

const router = express.Router();

router.post('', authenticateToken, groupsController.createGroup);
router.post('/:id/join', authenticateToken, authorizeSelf, groupsController.joinGroup);
router.get('/:id', authenticateToken, authorizeSelf, groupsController.getAllUserGroups);

router.get('/:groupId/info/:id', authenticateToken, authorizeSelf, groupsController.getGroupUserInfo);
router.put('/:groupId/privacy/:id', authenticateToken, authorizeSelf, groupsController.updateGroupUserPrivacy);
router.get('/:groupId/members', authenticateToken, requireGroupMember, groupsController.getMembersOfGroup);
router.delete('/:groupId/members/:userId', authenticateToken, groupsController.removeMember);
router.put('/:groupId/members/:userId/role', authenticateToken, groupsController.updateMemberRole);
router.get('/:groupId/history', authenticateToken, requireGroupMember, groupsController.getGroupBeersHistory);

router.post('/:groupId/meetups', authenticateToken, requireGroupMember, groupsController.createMeetup);
router.get('/:groupId/meetups', authenticateToken, requireGroupMember, groupsController.getGroupMeetups);
router.post('/:groupId/meetups/:id/:meetupId/attend', authenticateToken, authorizeSelf, requireGroupMember, requireMeetupInGroup, groupsController.attendToMeetUp);
router.get('/:groupId/meetups/:meetupId/attendees', authenticateToken, requireGroupMember, requireMeetupInGroup, groupsController.getMeetupAttendees);

export default router;