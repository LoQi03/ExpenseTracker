import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { HouseholdsModule } from '../households/households.module.js';
import { UsersModule } from '../users/users.module.js';
import { Invite, InviteSchema } from './invite.schema.js';
import { HouseholdInvitesController, InvitesController } from './invites.controller.js';
import { InvitesService } from './invites.service.js';

/** E02, AD-5: meghívó linkek. Függőség: invites → households → users. */
@Module({
  imports: [MongooseModule.forFeature([{ name: Invite.name, schema: InviteSchema }]), HouseholdsModule, UsersModule],
  controllers: [HouseholdInvitesController, InvitesController],
  providers: [InvitesService],
})
export class InvitesModule {}
