import GroupsModel from '../models/groups.model.js';

// Respon 404 i no 403: així no revelem si el grup existeix, i l'app no ho
// confon amb un token caducat (les versions actuals reintenten tots els 403).
const requireGroupMember = async (req, res, next) => {
  try {
    const role = await GroupsModel.getUserRole(req.params.groupId, req.user.id);
    if (!role) {
      return res.status(404).json({ message: 'Grup no trobat' });
    }
    next();
  } catch (error) {
    console.error('Error al comprovar el membre del grup:', error);
    return res.status(500).json({ message: 'Error al comprovar els permisos del grup' });
  }
};

// Comprova que la quedada és del grup de la URL
const requireMeetupInGroup = async (req, res, next) => {
  try {
    const { groupId, meetupId } = req.params;
    if (!(await GroupsModel.meetupBelongsToGroup(meetupId, groupId))) {
      return res.status(404).json({ message: 'Quedada no trobada' });
    }
    next();
  } catch (error) {
    console.error('Error al comprovar la quedada:', error);
    return res.status(500).json({ message: 'Error al comprovar la quedada' });
  }
};

export { requireGroupMember, requireMeetupInGroup };
