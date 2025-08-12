require('dotenv').config();
const express = require('express');
const cors = require('cors');
const app = express();
const admin = require('firebase-admin');
const cookieParser = require('cookie-parser');
const decoded = Buffer.from(process.env.FB_SERVICE_KEY, 'base64').toString(
  'utf-8'
);

const serviceAccount = JSON.parse(decoded);

const port = process.env.PORT || 3000;

// Middleware

app.use(cors());
app.use(express.json());
app.use(cookieParser());

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
});

const verifyFirebaseToken = async (req, res, next) => {
  const authHeader = req.headers?.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).send({ error: 'Unauthorized Access' });
  }
  const token = authHeader.split(' ')[1];
  try {
    const decoded = await admin.auth().verifyIdToken(token);
    req.decoded = decoded;

    next();
  } catch (error) {
    return res.status(401).send({ error: 'Unauthorized Access' });
  }
};
const verifyTokenEmail = (req, res, next) => {
  const requestedEmail = req.query.email;
  const tokenEmail = req.decoded.email;
  console.log(tokenEmail, requestedEmail);

  if (!tokenEmail || tokenEmail !== requestedEmail) {
    return res.status(403).send({ error: 'Forbidden Access: Email mismatch' });
  }

  next();
};
// MongoDB
const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');

const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@cluster0.zsjpk5h.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0`;

// Create a MongoClient with a MongoClientOptions object to set the Stable API version
const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  },
});

async function run() {
  try {
    // Connect the client to the server	(optional starting in v4.7)
    // await client.connect();
    const assignmentCollection = client.db('eduloop').collection('assignment');
    const submissionCollection = client.db('eduloop').collection('submission');

    // Assigenment Related APi
    // Create Assignment
    app.post('/assignments', verifyFirebaseToken, async (req, res) => {
      const assignment = req.body;

      const result = await assignmentCollection.insertOne(assignment);
      res.send(result);
    });
    app.get('/assignments', async (req, res) => {
      const { difficulty } = req.query;
      if (difficulty) {
        const query = { difficulty };
        const result = await assignmentCollection.find(query).toArray();
        res.send(result);
      } else {
        const result = await assignmentCollection.find().toArray();
        res.send(result);
      }
    });
    app.get('/assignments/:id', async (req, res) => {
      const id = req.params.id;
      const query = { _id: new ObjectId(id) };
      const result = await assignmentCollection.findOne(query);
      res.send(result);
    });
    app.patch(
      '/assignments/:id',
      verifyFirebaseToken,
      verifyTokenEmail,
      async (req, res) => {
        const id = req.params.id;
        const assignment = req.body;
        const query = { _id: new ObjectId(id) };
        const updateDoc = {
          $set: {
            ...assignment,
          },
        };
        const result = await assignmentCollection.updateOne(query, updateDoc);
        res.send(result);
      }
    );
    app.delete(
      '/assignments/:id',
      verifyFirebaseToken,
      verifyTokenEmail,
      async (req, res) => {
        const id = req.params.id;
        const query = { _id: new ObjectId(id) };
        const result = await assignmentCollection.deleteOne(query);
        res.send(result);
      }
    );

    // Submison Rerlated Api
    app.post('/submissions', verifyFirebaseToken, async (req, res) => {
      const submission = req.body;
      const tokenEmail = req.decoded.email;
      submission.submitedByEmail = tokenEmail;
      const result = await submissionCollection.insertOne(submission);
      res.send(result);
    });
    app.get('/submissions/:id', verifyFirebaseToken, async (req, res) => {
      const id = req.params.id;
      const query = { _id: new ObjectId(id) };
      const result = await submissionCollection.findOne(query);
      res.send(result);
    });
    app.get('/submissions', verifyFirebaseToken, async (req, res) => {
      const { status } = req.query;

      if (status) {
        const query = { status };

        const result = await submissionCollection.find(query).toArray();
        for (const submission of result) {
          const assignmentID = submission.assignmentID;
          const assignmentQuery = { _id: new ObjectId(assignmentID) };
          const assignment = await assignmentCollection.findOne(
            assignmentQuery
          );
          submission.title = assignment.title;
          submission.marks = assignment.marks;
        }
        res.send(result);
      } else {
        const result = await submissionCollection.find().toArray();
        res.send(result);
      }

      // console.log(result);
    });
    app.get(
      '/myattemptassignments',
      verifyFirebaseToken,
      verifyTokenEmail,
      async (req, res) => {
        const email = req.decoded.email;
        if (email) {
          const query = { submitedByEmail: email };

          const result = await submissionCollection.find(query).toArray();
          for (const submission of result) {
            const assignmentID = submission.assignmentID;
            const assignmentQuery = { _id: new ObjectId(assignmentID) };
            const assignment = await assignmentCollection.findOne(
              assignmentQuery
            );
            submission.title = assignment.title;
            submission.marks = assignment.marks;
          }
          res.send(result);
        }
      }
    );

    app.patch('/submissions/:id', verifyFirebaseToken, async (req, res) => {
      const id = req.params.id;
      const submission = req.body;
      const tokenEmail = req.decoded.email;
      console.log(tokenEmail);

      const query = { _id: new ObjectId(id) };
      const submissonField = await submissionCollection.findOne(query);
      console.log(submissonField.submitedByEmail);

      if (submissonField.submitedByEmail === tokenEmail) {
        return res
          .status(403)
          .send({ error: 'Forbidden Access: Email mismatch' });
      }
      const updateDoc = {
        $set: {
          ...submission,
        },
      };
      const result = await submissionCollection.updateOne(query, updateDoc);
      res.send(result);
    });
    app.get('/stats', async (req, res) => {
      try {
        const totalAssignments = await assignmentCollection.countDocuments();
        const totalSubmissions = await submissionCollection.countDocuments();
        const totalMarked = await submissionCollection.countDocuments({
          Obtainedmarks: { $exists: true, $ne: '' },
        });
        const totalPending = await submissionCollection.countDocuments({
          $or: [{ Obtainedmarks: { $exists: false } }, { Obtainedmarks: '' }],
        });

        // List users from Firebase Admin (max 1000)
        const userList = await admin.auth().listUsers(1000);
        const totalUsers = userList.users.length;

        res.send({
          totalAssignments,
          totalSubmissions,
          totalMarked,
          totalPending,
          totalUsers,
        });
      } catch (error) {
        console.error(error);
        res.status(500).send({ error: 'Failed to fetch statistics' });
      }
    });

    // Send a ping to confirm a successful connection
    // await client.db('admin').command({ ping: 1 });
    // console.log(
    //   'Pinged your deployment. You successfully connected to MongoDB!'
    // );
  } finally {
    // Ensures that the client will close when you finish/error
    // await client.close();
  }
}
run().catch(console.dir);

app.get('/', (req, res) => {
  res.send('Eduloop Server IS Running!');
});

app.listen(port, () => {
  console.log(`Eduloop Code Server is running on port ${port}`);
});
