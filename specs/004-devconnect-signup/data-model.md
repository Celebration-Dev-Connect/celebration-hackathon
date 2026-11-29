# DevConnect signup data

## Invitation request

- **Invitation.githubId** is the verified GitHub numeric account ID and unique key.
- **Invitation.login** is the verified GitHub handle displayed to hosts.
- **Invitation.status** is pending, sending, invited, member, or retry. Only a host can reserve
  a request for sending. A retry reconciles with GitHub before attempting delivery again.
- **Invitation.updatedAt** records the last review or delivery status change.

## Event RSVP

- **RSVP.id** is the unique browser-generated UUID that makes submission retries safe.
- **RSVP.name** is a trimmed display name from 1 to 60 characters.
- **RSVP.dietary** is optional text up to 500 characters for the event hosts. Blank means no
  note. Delete notes after meal planning and follow-up.
- **RSVP.createdAt** is the submission timestamp.

Public files contain no submitted records. The GitHub flow does not use or receive RSVP data.
